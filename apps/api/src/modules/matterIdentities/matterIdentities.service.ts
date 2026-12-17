import {
  canTransition,
  MATTER_IDENTITY_TRANSITIONS,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type CredentialProfile,
  type MatterIdentityDto,
  type MatterIdentityStatus,
  type MatterProviderInfoDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { ManufacturingProfilesRepository } from '@/modules/manufacturingProfiles/manufacturingProfiles.repository';
import { ProductsRepository } from '@/modules/products/products.repository';
import type { RegisterMatterIdentityDto, UpdateMatterIdentityDto } from './matterIdentities.dto';
import { toMatterIdentityDto } from './matterIdentities.mapper';
import { MatterIdentitiesRepository } from './matterIdentities.repository';
import { getMatterCredentialProvider, MATTER_PROVIDER_CATALOGUE } from './providers';

export type OnIdentityInvalidatedHook = (
  identityId: string,
  deviceId: string,
  tx: AuraTransaction,
) => Promise<void>;

@Injectable()
export class MatterIdentitiesService {
  private readonly invalidationHooks: OnIdentityInvalidatedHook[] = [];

  constructor(
    private readonly database: DatabaseService,
    private readonly repository: MatterIdentitiesRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly profilesRepository: ManufacturingProfilesRepository,
    private readonly auditService: AuditService,
  ) {}

  registerInvalidationHook(hook: OnIdentityInvalidatedHook): void {
    this.invalidationHooks.push(hook);
  }

  listProviders(): readonly MatterProviderInfoDto[] {
    return MATTER_PROVIDER_CATALOGUE;
  }

  async list(params: {
    deviceId?: string;
    status?: MatterIdentityStatus;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<MatterIdentityDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.repository.list(
      {
        deviceId: params.deviceId,
        status: params.status,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(toMatterIdentityDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async getById(id: string): Promise<MatterIdentityDto> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Matter identity ${id} not found`);
    }
    return toMatterIdentityDto(row);
  }

  async getCurrentByDeviceId(deviceId: string): Promise<MatterIdentityDto> {
    const row = await this.repository.findCurrentByDeviceId(deviceId);
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `No current Matter identity for device ${deviceId}`,
      );
    }
    return toMatterIdentityDto(row);
  }

  async listHistoryByDeviceId(deviceId: string): Promise<MatterIdentityDto[]> {
    const rows = await this.repository.listHistoryByDeviceId(deviceId);
    return rows.map(toMatterIdentityDto);
  }

  async register(
    input: RegisterMatterIdentityDto,
    options: { registeredBy?: 'operator' | 'provisioning'; tx?: AuraTransaction } = {},
  ): Promise<MatterIdentityDto> {
    const device = await this.devicesRepository.findById(input.deviceId, options.tx);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${input.deviceId} not found`);
    }
    if (!device.macAddress && !device.efuseId) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFIGURATION_INVALID',
        'Device must have a recorded MAC address or eFuse ID before registering a Matter identity',
      );
    }

    const product = await this.productsRepository.findById(device.productId);
    const profile = device.manufacturingProfileId
      ? await this.profilesRepository.findById(device.manufacturingProfileId)
      : null;

    const matterMeta = {
      vendorId: input.vendorId ?? product?.matterVendorId ?? null,
      productId:
        input.productId ??
        (typeof profile?.matter?.productId === 'number' ? profile.matter.productId : null),
      deviceType:
        input.deviceType ??
        (typeof profile?.matter?.deviceType === 'number' ? profile.matter.deviceType : null),
      serialNumber: device.serialNumber,
    };

    const run = async (tx: AuraTransaction): Promise<MatterIdentityDto> => {
      const existing = await this.repository.findCurrentByDeviceId(device.id, tx);
      if (existing && !input.supersedeCurrent) {
        if (options.registeredBy === 'provisioning') {
          return toMatterIdentityDto(existing);
        }
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CONFLICT',
          'Device already has a current Matter identity; pass supersedeCurrent=true to replace it',
        );
      }

      const now = new Date();
      let supersedesId: string | null = null;
      if (existing) {
        supersedesId = existing.id;
        await this.repository.update(
          existing.id,
          {
            current: false,
            status: 'superseded',
            supersededAt: now,
            updatedAt: now,
          },
          tx,
        );
        for (const hook of this.invalidationHooks) {
          await hook(existing.id, device.id, tx);
        }
        await this.auditService.record(
          {
            action: 'matterIdentity.supersede',
            result: 'success',
            targetType: 'matter_identity',
            targetId: existing.id,
            metadata: { deviceId: device.id },
          },
          { tx },
        );
      }

      const created = await this.repository.create(
        {
          id: generateUuidV7(),
          deviceId: device.id,
          status: 'registered',
          identityType: 'device_attestation',
          current: true,
          supersedesId,
          provider: null,
          credentialProfile: null,
          credentialKind: 'none',
          credentialReference: null,
          credentialVersion: 0,
          certificateSerial: null,
          verificationStatus: 'not_verified',
          registeredBy: options.registeredBy ?? 'operator',
          matter: matterMeta,
          hardwareBinding: {
            macAddress: device.macAddress,
            efuseId: device.efuseId,
          },
          attestation: null,
          verification: null,
          lastError: null,
          issuedAt: null,
          verifiedAt: null,
          revokedAt: null,
          supersededAt: null,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      await this.devicesRepository.updateById(
        device.id,
        { matterIdentityId: created.id, updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'matterIdentity.register',
          result: 'success',
          targetType: 'matter_identity',
          targetId: created.id,
          metadata: {
            deviceId: device.id,
            registeredBy: created.registeredBy,
            supersedesId,
          },
        },
        { tx },
      );

      return toMatterIdentityDto(created);
    };

    if (options.tx) {
      return run(options.tx);
    }
    return this.database.tx(run);
  }

  async update(id: string, input: UpdateMatterIdentityDto): Promise<MatterIdentityDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Matter identity ${id} not found`);
    }
    if (existing.credentialKind !== 'none' || existing.status !== 'registered') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'IMMUTABLE_FIELD',
        'Matter identity metadata can only be edited before credential issuance',
      );
    }

    const updated = await this.repository.update(id, {
      matter: {
        ...existing.matter,
        ...(input.vendorId !== undefined ? { vendorId: input.vendorId } : {}),
        ...(input.productId !== undefined ? { productId: input.productId } : {}),
        ...(input.deviceType !== undefined ? { deviceType: input.deviceType } : {}),
      },
      updatedAt: new Date(),
    });

    await this.auditService.record({
      action: 'matterIdentity.update',
      result: 'success',
      targetType: 'matter_identity',
      targetId: id,
      metadata: { deviceId: existing.deviceId },
    });

    return toMatterIdentityDto(updated!);
  }

  /**
   * Issues Matter attestation credentials via the selected provider.
   * - Emits fail-closed `matterIdentity.issueRequested` audit BEFORE calling provider.
   * - Uses atomic compare-and-set on `credential_kind = 'none'` to prevent double issuance.
   * - `production` provider always fails with 503 PRODUCTION_PROVIDER_UNAVAILABLE and marks identity `failed`.
   */
  async issue(id: string, providerId: CredentialProfile): Promise<MatterIdentityDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Matter identity ${id} not found`);
    }
    if (!existing.current) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'Cannot issue credentials for a non-current Matter identity',
      );
    }
    if (
      existing.credentialKind !== 'none' ||
      !canTransition(MATTER_IDENTITY_TRANSITIONS, existing.status, 'credential_issued')
    ) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Matter identity cannot be issued in state ${existing.status}`,
      );
    }

    // Fail-closed mandatory audit (Spec §2.8, §3.6)
    await this.auditService.record(
      {
        action: 'matterIdentity.issueRequested',
        result: 'success',
        targetType: 'matter_identity',
        targetId: existing.id,
        metadata: { deviceId: existing.deviceId, provider: providerId },
      },
      { failClosed: true },
    );

    const provider = getMatterCredentialProvider(providerId);
    let outcome;
    try {
      outcome = await provider.issue(existing);
    } catch (err) {
      const code =
        err instanceof ApiException ? err.code : 'INTERNAL';
      const message = err instanceof Error ? err.message : 'Credential issuance failed';
      const now = new Date();
      await this.repository.update(existing.id, {
        status: 'failed',
        provider: providerId,
        credentialProfile: providerId,
        lastError: { code, message },
        updatedAt: now,
      });
      await this.auditService.record({
        action: 'matterIdentity.issueFailed',
        result: 'failure',
        targetType: 'matter_identity',
        targetId: existing.id,
        metadata: { deviceId: existing.deviceId, provider: providerId, code, message },
      });
      throw err;
    }

    const now = new Date();
    const updated = await this.repository.compareAndSetIssue(existing.id, {
      status: 'credential_issued',
      provider: providerId,
      credentialProfile: providerId,
      credentialKind: outcome.credentialKind,
      credentialReference: outcome.credentialReference,
      credentialVersion: existing.credentialVersion + 1,
      certificateSerial: outcome.certificateSerial,
      attestation: outcome.attestation,
      lastError: null,
      issuedAt: now,
      updatedAt: now,
    });

    if (!updated) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFLICT',
        'Matter identity was already issued by a concurrent request',
      );
    }

    await this.auditService.record({
      action: 'matterIdentity.issued',
      result: 'success',
      targetType: 'matter_identity',
      targetId: updated.id,
      metadata: {
        deviceId: updated.deviceId,
        provider: providerId,
        credentialKind: updated.credentialKind,
        chainVerified: outcome.attestation.chainVerified,
      },
    });

    return toMatterIdentityDto(updated);
  }

  async verify(id: string): Promise<MatterIdentityDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Matter identity ${id} not found`);
    }
    if (!existing.provider || existing.credentialKind === 'none') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'Matter identity must have credentials issued before verification',
      );
    }
    if (!canTransition(MATTER_IDENTITY_TRANSITIONS, existing.status, 'verified') && existing.status !== 'verified') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Cannot verify Matter identity in state ${existing.status}`,
      );
    }

    const provider = getMatterCredentialProvider(existing.provider);
    const result = await provider.verify(existing);
    const now = new Date();

    const updated = await this.repository.update(existing.id, {
      status: result.status === 'failed' ? 'failed' : 'verified',
      verificationStatus: result.status,
      verification: {
        status: result.status,
        chainVerified: result.chainVerified,
        checkedAt: now.toISOString(),
        steps: result.steps,
      },
      verifiedAt: result.status === 'failed' ? existing.verifiedAt : now,
      updatedAt: now,
    });

    await this.auditService.record({
      action: 'matterIdentity.verify',
      result: result.status === 'failed' ? 'failure' : 'success',
      targetType: 'matter_identity',
      targetId: existing.id,
      metadata: {
        deviceId: existing.deviceId,
        verificationStatus: result.status,
        chainVerified: result.chainVerified,
      },
    });

    return toMatterIdentityDto(updated!);
  }

  async revoke(id: string, reason?: string): Promise<MatterIdentityDto> {
    const updated = await this.database.tx(async (tx) => {
      const existing = await this.repository.findByIdForUpdate(id, tx);
      if (!existing) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Matter identity ${id} not found`);
      }
      if (!canTransition(MATTER_IDENTITY_TRANSITIONS, existing.status, 'revoked')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot revoke Matter identity in state ${existing.status}`,
        );
      }

      const now = new Date();
      const revoked = await this.repository.update(
        existing.id,
        {
          status: 'revoked',
          current: false,
          revokedAt: now,
          ...(reason ? { lastError: { code: 'REVOKED', message: reason } } : {}),
          updatedAt: now,
        },
        tx,
      );

      for (const hook of this.invalidationHooks) {
        await hook(existing.id, existing.deviceId, tx);
      }

      await this.auditService.record(
        {
          action: 'matterIdentity.revoke',
          result: 'success',
          targetType: 'matter_identity',
          targetId: existing.id,
          metadata: { deviceId: existing.deviceId, reason: reason ?? null },
        },
        { tx },
      );

      return revoked!;
    });

    return toMatterIdentityDto(updated);
  }
}
