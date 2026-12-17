import type {
  DeviceOnboardingSummaryDto,
  MatterOnboardingAssetDto,
  OnboardingAssetKind,
  OnboardingAssetStatus,
} from '@aura/contracts';
import {
  decodeManualCode,
  decodeQrPayload,
  encodeManualCode,
  encodeQrPayload,
  formatManualCode,
  isValidPasscode,
} from '@aura/matter-codec';
import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { MatterIdentitiesRepository } from '@/modules/matterIdentities/matterIdentities.repository';
import { MatterIdentitiesService } from '@/modules/matterIdentities/matterIdentities.service';
import type { GenerateOnboardingAssetsDto } from './onboardingAssets.dto';
import { toOnboardingAssetDto } from './onboardingAssets.mapper';
import { OnboardingAssetsRepository } from './onboardingAssets.repository';

const DEFAULT_FIXTURE_VID = 0xfff1;
const DEFAULT_FIXTURE_PID = 0x8000;
const DEFAULT_FIXTURE_DISCRIMINATOR = 3840;
const DEFAULT_FIXTURE_PASSCODE = 20202021;
const DEFAULT_FIXTURE_DISCOVERY = 0x02; // BLE

@Injectable()
export class OnboardingAssetsService implements OnModuleInit {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: OnboardingAssetsRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly matterIdentitiesRepository: MatterIdentitiesRepository,
    private readonly matterIdentitiesService: MatterIdentitiesService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit(): void {
    this.matterIdentitiesService.registerInvalidationHook(async (_identityId, deviceId, tx) => {
      const count = await this.repository.supersedeActiveForDevice(deviceId, tx);
      if (count > 0) {
        await this.auditService.record(
          {
            action: 'onboardingAsset.supersede',
            result: 'success',
            targetType: 'device',
            targetId: deviceId,
            metadata: { count, reason: 'matter_identity_invalidated' },
          },
          { tx },
        );
      }
    });
  }

  async list(filter: {
    deviceId?: string;
    assetKind?: OnboardingAssetKind;
    status?: OnboardingAssetStatus;
  }): Promise<MatterOnboardingAssetDto[]> {
    const rows = await this.repository.list(filter);
    return rows.map(toOnboardingAssetDto);
  }

  async getById(id: string): Promise<MatterOnboardingAssetDto> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Onboarding asset ${id} not found`);
    }
    return toOnboardingAssetDto(row);
  }

  async getDeviceSummary(deviceId: string): Promise<DeviceOnboardingSummaryDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${deviceId} not found`);
    }
    const qrRow = await this.repository.findActiveByDeviceAndKind(deviceId, 'qr_code');
    const manualRow = await this.repository.findActiveByDeviceAndKind(deviceId, 'manual_code');

    const reasons: string[] = [];
    if (!qrRow) {
      reasons.push('qr_code_missing');
    } else if (qrRow.status !== 'validated') {
      reasons.push('qr_code_not_validated');
    }
    if (!manualRow) {
      reasons.push('manual_code_missing');
    } else if (manualRow.status !== 'validated') {
      reasons.push('manual_code_not_validated');
    }

    return {
      deviceId,
      qrCode: qrRow ? toOnboardingAssetDto(qrRow) : null,
      manualCode: manualRow ? toOnboardingAssetDto(manualRow) : null,
      readyForLabelPrint: reasons.length === 0,
      reasons,
    };
  }

  /**
   * Generates QR + Manual onboarding assets for a device.
   * - Non-fixture generation without bench-provided public payload returns honest `blocked` records (`COMMISSIONING_DATA_BLOCKED`).
   * - Test fixtures (`isTestFixture: true`) encode via `@aura/matter-codec` and persist ONLY the public payload (never the raw passcode).
   */
  async generate(input: GenerateOnboardingAssetsDto): Promise<{
    items: MatterOnboardingAssetDto[];
    blocked: boolean;
    code?: 'COMMISSIONING_DATA_BLOCKED';
  }> {
    const device = await this.devicesRepository.findById(input.deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${input.deviceId} not found`);
    }

    const identity = await this.matterIdentitiesRepository.findCurrentByDeviceId(device.id);
    const now = new Date();

    if (!input.isTestFixture) {
      const reason =
        'COMMISSIONING_DATA_BLOCKED: control plane never stores or invents production passcodes; bench-provided public payload is required or pass isTestFixture=true for test fixtures.';
      const [qrBlocked, manualBlocked] = await this.database.tx(async (tx) => {
        const qr = await this.repository.create(
          {
            id: generateUuidV7(),
            deviceId: device.id,
            matterIdentityId: identity?.id ?? null,
            assetKind: 'qr_code',
            status: 'blocked',
            isTestFixture: false,
            payload: null,
            formattedManualCode: null,
            decodedMetadata: null,
            blockReason: reason,
            validation: null,
            generatedAt: null,
            validatedAt: null,
            revokedAt: null,
            supersededAt: null,
            createdAt: now,
            updatedAt: now,
          },
          tx,
        );
        const manual = await this.repository.create(
          {
            id: generateUuidV7(),
            deviceId: device.id,
            matterIdentityId: identity?.id ?? null,
            assetKind: 'manual_code',
            status: 'blocked',
            isTestFixture: false,
            payload: null,
            formattedManualCode: null,
            decodedMetadata: null,
            blockReason: reason,
            validation: null,
            generatedAt: null,
            validatedAt: null,
            revokedAt: null,
            supersededAt: null,
            createdAt: now,
            updatedAt: now,
          },
          tx,
        );
        await this.auditService.record(
          {
            action: 'onboardingAsset.generate',
            result: 'failure',
            targetType: 'device',
            targetId: device.id,
            metadata: { blocked: true, code: 'COMMISSIONING_DATA_BLOCKED' },
          },
          { tx },
        );
        return [qr, manual];
      });

      return {
        items: [toOnboardingAssetDto(qrBlocked), toOnboardingAssetDto(manualBlocked)],
        blocked: true,
        code: 'COMMISSIONING_DATA_BLOCKED',
      };
    }

    const vendorId = input.vendorId ?? identity?.matter.vendorId ?? DEFAULT_FIXTURE_VID;
    const productId = input.productId ?? identity?.matter.productId ?? DEFAULT_FIXTURE_PID;
    const discriminator = input.discriminator ?? DEFAULT_FIXTURE_DISCRIMINATOR;
    const passcode = input.passcode ?? DEFAULT_FIXTURE_PASSCODE;
    const discoveryCapabilities = input.discoveryCapabilities ?? DEFAULT_FIXTURE_DISCOVERY;

    if (!isValidPasscode(passcode)) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Provided Matter test fixture passcode is in the forbidden list or out of range',
      );
    }

    const qrPayload = encodeQrPayload({
      version: 0,
      vendorId,
      productId,
      customFlow: 0,
      discoveryCapabilities,
      discriminator,
      passcode,
    });
    const manualDigits = encodeManualCode({ discriminator, passcode });
    const formattedManual = formatManualCode(manualDigits);

    const [qrRow, manualRow] = await this.database.tx(async (tx) => {
      await this.repository.supersedeActiveForDevice(device.id, tx);

      const qr = await this.repository.create(
        {
          id: generateUuidV7(),
          deviceId: device.id,
          matterIdentityId: identity?.id ?? null,
          assetKind: 'qr_code',
          status: 'generated',
          isTestFixture: true,
          payload: qrPayload,
          formattedManualCode: null,
          decodedMetadata: {
            version: 0,
            vendorId,
            productId,
            customFlow: 0,
            discoveryCapabilities,
            discriminator,
          },
          blockReason: null,
          validation: null,
          generatedAt: now,
          validatedAt: null,
          revokedAt: null,
          supersededAt: null,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      const manual = await this.repository.create(
        {
          id: generateUuidV7(),
          deviceId: device.id,
          matterIdentityId: identity?.id ?? null,
          assetKind: 'manual_code',
          status: 'generated',
          isTestFixture: true,
          payload: manualDigits,
          formattedManualCode: formattedManual,
          decodedMetadata: {
            shortDiscriminator: (discriminator >>> 8) & 0xf,
          },
          blockReason: null,
          validation: null,
          generatedAt: now,
          validatedAt: null,
          revokedAt: null,
          supersededAt: null,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      await this.auditService.record(
        {
          action: 'onboardingAsset.generate',
          result: 'success',
          targetType: 'device',
          targetId: device.id,
          metadata: { isTestFixture: true, qrAssetId: qr.id, manualAssetId: manual.id },
        },
        { tx },
      );

      return [qr, manual];
    });

    return {
      items: [toOnboardingAssetDto(qrRow), toOnboardingAssetDto(manualRow)],
      blocked: false,
    };
  }

  async validate(id: string): Promise<MatterOnboardingAssetDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Onboarding asset ${id} not found`);
    }
    if (existing.status !== 'generated' && existing.status !== 'validated') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Cannot validate onboarding asset in state ${existing.status}`,
      );
    }
    if (!existing.payload) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'COMMISSIONING_DATA_BLOCKED',
        'Onboarding asset has no payload to validate',
      );
    }

    const now = new Date();
    let ok = false;
    let detail = '';
    try {
      if (existing.assetKind === 'qr_code') {
        const decoded = decodeQrPayload(existing.payload);
        ok = true;
        detail = `Decoded Base-38 QR (VID=0x${decoded.vendorId.toString(16).toUpperCase()}, PID=0x${decoded.productId.toString(16).toUpperCase()})`;
      } else {
        const decoded = decodeManualCode(existing.payload);
        ok = true;
        detail = `Verified Verhoeff check digit (shortDiscriminator=${decoded.shortDiscriminator})`;
      }
    } catch (err) {
      ok = false;
      detail = err instanceof Error ? err.message : 'Validation failed';
    }

    const updated = await this.repository.update(existing.id, {
      status: ok ? 'validated' : 'failed',
      validation: {
        ok,
        checkedAt: now.toISOString(),
        detail,
      },
      validatedAt: ok ? now : existing.validatedAt,
      updatedAt: now,
    });

    await this.auditService.record({
      action: 'onboardingAsset.validate',
      result: ok ? 'success' : 'failure',
      targetType: 'matter_onboarding_asset',
      targetId: existing.id,
      metadata: { deviceId: existing.deviceId, assetKind: existing.assetKind, ok, detail },
    });

    return toOnboardingAssetDto(updated!);
  }

  async revoke(id: string): Promise<MatterOnboardingAssetDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Onboarding asset ${id} not found`);
    }
    if (existing.status === 'revoked' || existing.status === 'superseded') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Onboarding asset is already ${existing.status}`,
      );
    }

    const now = new Date();
    const updated = await this.repository.update(existing.id, {
      status: 'revoked',
      revokedAt: now,
      updatedAt: now,
    });

    await this.auditService.record({
      action: 'onboardingAsset.revoke',
      result: 'success',
      targetType: 'matter_onboarding_asset',
      targetId: existing.id,
      metadata: { deviceId: existing.deviceId, assetKind: existing.assetKind },
    });

    return toOnboardingAssetDto(updated!);
  }
}
