import {
  allowedTransitions,
  BATCH_TRANSITIONS,
  canTransition,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type BatchStatus,
  type ManufacturingBatchDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { HardwareRevisionsRepository } from '@/modules/hardware-revisions/hardware-revisions.repository';
import { ManufacturingProfilesRepository } from '@/modules/manufacturing-profiles/manufacturing-profiles.repository';
import { ProductsRepository } from '@/modules/products/products.repository';
import type { CreateManufacturingBatchDto, UpdateManufacturingBatchDto } from './manufacturing-batches.dto';
import { mapManufacturingBatchRowToDto } from './manufacturing-batches.mapper';
import { ManufacturingBatchesRepository } from './manufacturing-batches.repository';

@Injectable()
export class ManufacturingBatchesService {
  constructor(
    private readonly manufacturingBatchesRepository: ManufacturingBatchesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly manufacturingProfilesRepository: ManufacturingProfilesRepository,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<ManufacturingBatchDto | null> {
    const row = await this.manufacturingBatchesRepository.findById(id);
    if (!row) return null;
    const counts = await this.manufacturingBatchesRepository.countDevicesForBatches([row.id]);
    return mapManufacturingBatchRowToDto(row, counts.get(row.id) ?? 0);
  }

  async list(params: {
    productId?: string;
    status?: BatchStatus;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<ManufacturingBatchDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.manufacturingBatchesRepository.list(
      { productId: params.productId, status: params.status, cursor: cursor ?? undefined },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const counts = await this.manufacturingBatchesRepository.countDevicesForBatches(pageRows.map((r) => r.id));
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((r) => mapManufacturingBatchRowToDto(r, counts.get(r.id) ?? 0)),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: CreateManufacturingBatchDto): Promise<ManufacturingBatchDto> {
    const product = await this.productsRepository.findById(input.productId);
    if (!product) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Parent product does not exist');
    }

    const revision = await this.hardwareRevisionsRepository.findById(input.hardwareRevisionId);
    if (!revision || revision.productId !== input.productId) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'PARENT_MISMATCH',
        'Hardware revision does not belong to the specified product',
      );
    }

    if (input.manufacturingProfileId) {
      const profile = await this.manufacturingProfilesRepository.findById(input.manufacturingProfileId);
      if (
        !profile ||
        profile.productId !== input.productId ||
        profile.hardwareRevisionId !== input.hardwareRevisionId
      ) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Manufacturing profile does not match product and hardware revision',
        );
      }
    }

    const now = new Date();
    const created = await this.manufacturingBatchesRepository.create({
      id: generateUuidV7(),
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      notes: input.notes !== undefined ? (input.notes?.trim() ?? null) : null,
      productId: input.productId,
      hardwareRevisionId: input.hardwareRevisionId,
      manufacturingProfileId: input.manufacturingProfileId ?? null,
      firmwareReference: input.firmwareReference ?? null,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapManufacturingBatchRowToDto(created, 0);
    await this.auditService.record({
      action: 'batch.create',
      result: 'success',
      targetType: 'manufacturing_batch',
      targetId: dto.id,
      metadata: { code: dto.code, productId: dto.productId, hardwareRevisionId: dto.hardwareRevisionId },
    });
    return dto;
  }

  async update(id: string, input: UpdateManufacturingBatchDto): Promise<ManufacturingBatchDto> {
    if (
      input.code !== undefined ||
      input.productId !== undefined ||
      input.hardwareRevisionId !== undefined ||
      input.manufacturingProfileId !== undefined
    ) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'IMMUTABLE_FIELD',
        'Batch code, productId, hardwareRevisionId, and manufacturingProfileId are immutable',
      );
    }

    const existing = await this.manufacturingBatchesRepository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }

    const fromStatus = existing.status as BatchStatus;
    const transitioning = input.status !== undefined && input.status !== fromStatus;
    if (transitioning && !canTransition(BATCH_TRANSITIONS, fromStatus, input.status!)) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Cannot transition batch from "${fromStatus}" to "${input.status}"`,
        {
          details: {
            from: fromStatus,
            to: input.status,
            allowed: allowedTransitions(BATCH_TRANSITIONS, fromStatus),
          },
        },
      );
    }

    const updated = await this.manufacturingBatchesRepository.updateById(id, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() ?? null } : {}),
      ...(input.firmwareReference !== undefined ? { firmwareReference: input.firmwareReference } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    });

    const counts = await this.manufacturingBatchesRepository.countDevicesForBatches([updated.id]);
    const dto = mapManufacturingBatchRowToDto(updated, counts.get(updated.id) ?? 0);

    await this.auditService.record({
      action: transitioning ? 'batch.transition' : 'batch.update',
      result: 'success',
      targetType: 'manufacturing_batch',
      targetId: dto.id,
      metadata: transitioning ? { from: fromStatus, to: dto.status } : { name: dto.name },
    });

    return dto;
  }
}
