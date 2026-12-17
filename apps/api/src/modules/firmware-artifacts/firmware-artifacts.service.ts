import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type FirmwareArtifactDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { encodeFirmwareId, FirmwareFsService } from '@/infrastructure/storage/firmware-fs';
import { AuditService } from '@/modules/audit/audit.service';
import { SigningService } from '@/modules/signing/signing.service';
import type { ImportFirmwareArtifactDto } from './firmware-artifacts.dto';
import { mapFirmwareArtifactRowToDto } from './firmware-artifacts.mapper';
import { FirmwareArtifactsRepository } from './firmware-artifacts.repository';

@Injectable()
export class FirmwareArtifactsService {
  constructor(
    private readonly firmwareArtifactsRepository: FirmwareArtifactsRepository,
    private readonly firmwareFs: FirmwareFsService,
    private readonly signingService: SigningService,
    private readonly auditService: AuditService,
  ) {}

  async list(params: {
    deviceTarget?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<FirmwareArtifactDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.firmwareArtifactsRepository.list(
      { deviceTarget: params.deviceTarget, cursor: cursor ?? undefined },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    const shallowStates = await this.signingService.computeShallowStates(
      pageRows.map((row) => ({
        firmwareId: encodeFirmwareId(row.storageKey),
        expectedSha256: row.sha256,
      })),
    );

    return {
      items: pageRows.map((row) =>
        mapFirmwareArtifactRowToDto(
          row,
          shallowStates.get(encodeFirmwareId(row.storageKey)) ?? { state: 'unsigned', verified: false },
        ),
      ),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async findByIdDeep(id: string): Promise<FirmwareArtifactDto | null> {
    const row = await this.firmwareArtifactsRepository.findById(id);
    if (!row) return null;
    const signing = await this.signingService.verifyDeep(row.storageKey, row.sha256);
    return mapFirmwareArtifactRowToDto(row, signing);
  }

  async importArtifact(input: ImportFirmwareArtifactDto): Promise<FirmwareArtifactDto> {
    const resolved = this.firmwareFs.resolveStorageKey(input.storageKey);
    const { sha256, sizeBytes } = await this.firmwareFs.hashFileSha256(resolved.absolutePath);

    if (input.expectedSha256 && input.expectedSha256.toLowerCase() !== sha256) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'ARTIFACT_DIGEST_MISMATCH',
        'Computed SHA-256 does not match expectedSha256',
        { details: { expected: input.expectedSha256.toLowerCase(), actual: sha256 } },
      );
    }

    const created = await this.firmwareArtifactsRepository.create({
      id: generateUuidV7(),
      filename: resolved.filename,
      storageKey: resolved.storageKey,
      sha256,
      sizeBytes,
      deviceTarget: resolved.device,
      hardwareTarget: resolved.hardwareRevision,
      build: input.build ?? null,
      source: 'import',
      createdAt: new Date(),
    });

    const signing = await this.signingService.verifyDeep(created.storageKey, created.sha256);
    const dto = mapFirmwareArtifactRowToDto(created, signing);

    await this.auditService.record({
      action: 'firmwareArtifact.import',
      result: 'success',
      targetType: 'firmware_artifact',
      targetId: dto.id,
      metadata: { storageKey: dto.storageKey, sha256: dto.sha256, sizeBytes: dto.sizeBytes },
    });

    return dto;
  }
}
