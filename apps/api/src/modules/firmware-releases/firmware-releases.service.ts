import {
  allowedTransitions,
  canTransition,
  FIRMWARE_RELEASE_TRANSITIONS,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type DeviceDto,
  type FirmwareChannel,
  type FirmwareReleaseDto,
  type FirmwareReleaseStatus,
  type PaginatedResponse,
  type ReleaseBlockingReason,
  type ReleaseReadinessDto,
  type SigningStateDto,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { mapDeviceRowToDto } from '@/modules/devices/devices.mapper';
import { FirmwareArtifactsRepository } from '@/modules/firmware-artifacts/firmware-artifacts.repository';
import { HardwareRevisionsRepository } from '@/modules/hardware-revisions/hardware-revisions.repository';
import { ProductsRepository } from '@/modules/products/products.repository';
import { SigningService } from '@/modules/signing/signing.service';
import type { CreateFirmwareReleaseDto, UpdateFirmwareReleaseDto } from './firmware-releases.dto';
import { mapFirmwareReleaseRowToDto } from './firmware-releases.mapper';
import { FirmwareReleasesRepository } from './firmware-releases.repository';
import type { FirmwareReleaseRow } from './firmware-releases.schema';

@Injectable()
export class FirmwareReleasesService {
  constructor(
    private readonly firmwareReleasesRepository: FirmwareReleasesRepository,
    private readonly firmwareArtifactsRepository: FirmwareArtifactsRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly signingService: SigningService,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<FirmwareReleaseDto | null> {
    const row = await this.firmwareReleasesRepository.findById(id);
    return row ? mapFirmwareReleaseRowToDto(row) : null;
  }

  async list(params: {
    productId?: string;
    status?: FirmwareReleaseStatus;
    channel?: FirmwareChannel;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<FirmwareReleaseDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.firmwareReleasesRepository.list(
      {
        productId: params.productId,
        status: params.status,
        channel: params.channel,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapFirmwareReleaseRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  private async assertRevisionsBelongToProduct(productId: string, revisionIds: string[]): Promise<void> {
    for (const revId of revisionIds) {
      const rev = await this.hardwareRevisionsRepository.findById(revId);
      if (!rev || rev.productId !== productId) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          `Hardware revision ${revId} does not belong to product ${productId}`,
        );
      }
    }
  }

  async create(input: CreateFirmwareReleaseDto): Promise<FirmwareReleaseDto> {
    const product = await this.productsRepository.findById(input.productId);
    if (!product) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Parent product does not exist');
    }

    const artifact = await this.firmwareArtifactsRepository.findById(input.artifactId);
    if (!artifact) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Firmware artifact does not exist');
    }

    const uniqueRevisionIds = Array.from(new Set(input.hardwareRevisionIds));
    await this.assertRevisionsBelongToProduct(input.productId, uniqueRevisionIds);

    const now = new Date();
    const created = await this.firmwareReleasesRepository.create({
      id: generateUuidV7(),
      productId: input.productId,
      version: input.version.trim(),
      name: input.name.trim(),
      channel: input.channel,
      status: 'draft',
      artifactId: input.artifactId,
      hardwareRevisionIds: uniqueRevisionIds,
      releaseNotes: input.releaseNotes !== undefined ? (input.releaseNotes?.trim() ?? null) : null,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapFirmwareReleaseRowToDto(created);
    await this.auditService.record({
      action: 'firmwareRelease.create',
      result: 'success',
      targetType: 'firmware_release',
      targetId: dto.id,
      metadata: { productId: dto.productId, version: dto.version, channel: dto.channel },
    });
    return dto;
  }

  /**
   * Deep on-disk readiness verification (Spec §2.5, Plan ★18).
   * Collects ALL blocking reasons before returning.
   */
  async evaluateReadiness(release: FirmwareReleaseRow): Promise<ReleaseReadinessDto> {
    const reasons: ReleaseBlockingReason[] = [];
    let signing: SigningStateDto | null = null;

    // Hardware revision compatibility check
    let hardwareOk = release.hardwareRevisionIds.length > 0;
    for (const revId of release.hardwareRevisionIds) {
      const rev = await this.hardwareRevisionsRepository.findById(revId);
      if (!rev || rev.productId !== release.productId) {
        hardwareOk = false;
        break;
      }
    }
    if (!hardwareOk) {
      reasons.push('incompatible_hardware');
    }

    const artifact = await this.firmwareArtifactsRepository.findById(release.artifactId);
    if (!artifact) {
      reasons.push('artifact_missing');
    } else {
      signing = await this.signingService.verifyDeep(artifact.storageKey, artifact.sha256);
      if (signing.state === 'unsigned') {
        reasons.push('unsigned');
      } else if (signing.state === 'stale') {
        reasons.push('signature_stale');
      } else if (signing.state === 'invalid') {
        if (signing.reason === 'artifact_file_missing') {
          reasons.push('artifact_file_missing');
        } else if (signing.reason === 'artifact_bytes_changed') {
          reasons.push('artifact_bytes_changed');
        } else {
          reasons.push('signature_invalid');
        }
      }
    }

    return {
      releaseId: release.id,
      ready: reasons.length === 0,
      reasons,
      signing,
    };
  }

  async getReadinessById(id: string): Promise<ReleaseReadinessDto> {
    const release = await this.firmwareReleasesRepository.findById(id);
    if (!release) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    return this.evaluateReadiness(release);
  }

  async update(id: string, input: UpdateFirmwareReleaseDto): Promise<FirmwareReleaseDto> {
    const existing = await this.firmwareReleasesRepository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }

    const fromStatus = existing.status as FirmwareReleaseStatus;

    // Identity fields frozen outside draft (Spec §2.5)
    if (
      fromStatus !== 'draft' &&
      (input.version !== undefined ||
        input.channel !== undefined ||
        input.artifactId !== undefined ||
        input.hardwareRevisionIds !== undefined)
    ) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'IMMUTABLE_FIELD',
        'version, channel, artifactId, and hardwareRevisionIds are frozen outside draft status',
      );
    }

    if (input.artifactId) {
      const artifact = await this.firmwareArtifactsRepository.findById(input.artifactId);
      if (!artifact) {
        throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Firmware artifact does not exist');
      }
    }

    let uniqueRevisionIds: string[] | undefined;
    if (input.hardwareRevisionIds) {
      uniqueRevisionIds = Array.from(new Set(input.hardwareRevisionIds));
      await this.assertRevisionsBelongToProduct(existing.productId, uniqueRevisionIds);
    }

    const transitioning = input.status !== undefined && input.status !== fromStatus;
    if (transitioning && !canTransition(FIRMWARE_RELEASE_TRANSITIONS, fromStatus, input.status!)) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Cannot transition firmware release from "${fromStatus}" to "${input.status}"`,
        {
          details: {
            from: fromStatus,
            to: input.status,
            allowed: allowedTransitions(FIRMWARE_RELEASE_TRANSITIONS, fromStatus),
          },
        },
      );
    }

    // Promoting testing -> released requires deep readiness verification (Spec §2.5)
    if (transitioning && input.status === 'released') {
      const readiness = await this.evaluateReadiness(existing);
      if (!readiness.ready) {
        await this.auditService.record({
          action: 'firmwareRelease.promotionBlocked',
          result: 'failure',
          targetType: 'firmware_release',
          targetId: existing.id,
          metadata: { reasons: readiness.reasons },
        });
        throw new ApiException(
          HttpStatus.CONFLICT,
          'RELEASE_NOT_READY',
          `Release cannot be promoted: ${readiness.reasons.join(', ')}`,
          { details: { reasons: readiness.reasons } },
        );
      }
    }

    const now = new Date();
    const updated = await this.firmwareReleasesRepository.updateById(id, {
      ...(input.version !== undefined ? { version: input.version.trim() } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.channel !== undefined ? { channel: input.channel } : {}),
      ...(input.artifactId !== undefined ? { artifactId: input.artifactId } : {}),
      ...(uniqueRevisionIds !== undefined ? { hardwareRevisionIds: uniqueRevisionIds } : {}),
      ...(input.releaseNotes !== undefined ? { releaseNotes: input.releaseNotes?.trim() ?? null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(transitioning && input.status === 'released' ? { releasedAt: now } : {}),
      ...(transitioning && input.status === 'retired' ? { retiredAt: now } : {}),
      updatedAt: now,
    });

    const dto = mapFirmwareReleaseRowToDto(updated);
    await this.auditService.record({
      action: transitioning ? 'firmwareRelease.transition' : 'firmwareRelease.update',
      result: 'success',
      targetType: 'firmware_release',
      targetId: dto.id,
      metadata: transitioning ? { from: fromStatus, to: dto.status } : { name: dto.name },
    });
    return dto;
  }

  async listDevicesOnRelease(id: string): Promise<{ items: DeviceDto[] }> {
    const release = await this.firmwareReleasesRepository.findById(id);
    if (!release) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    const rows = await this.firmwareReleasesRepository.findDevicesOnRelease(id);
    return { items: rows.map(mapDeviceRowToDto) };
  }
}
