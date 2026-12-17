import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type HardwareRevisionDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { ProductsRepository } from '@/modules/products/products.repository';
import type { CreateHardwareRevisionDto, UpdateHardwareRevisionDto } from './hardware-revisions.dto';
import { mapHardwareRevisionRowToDto } from './hardware-revisions.mapper';
import { HardwareRevisionsRepository } from './hardware-revisions.repository';

@Injectable()
export class HardwareRevisionsService {
  constructor(
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<HardwareRevisionDto | null> {
    const row = await this.hardwareRevisionsRepository.findById(id);
    return row ? mapHardwareRevisionRowToDto(row) : null;
  }

  async list(params: {
    productId?: string;
    active?: boolean;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<HardwareRevisionDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.hardwareRevisionsRepository.list(
      { productId: params.productId, active: params.active, cursor: cursor ?? undefined },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapHardwareRevisionRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: CreateHardwareRevisionDto): Promise<HardwareRevisionDto> {
    const product = await this.productsRepository.findById(input.productId);
    if (!product) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Parent product does not exist');
    }

    const now = new Date();
    const created = await this.hardwareRevisionsRepository.create({
      id: generateUuidV7(),
      productId: input.productId,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      chip: input.chip !== undefined ? (input.chip?.trim() ?? null) : null,
      flashSize: input.flashSize ?? null,
      partitionScheme: input.partitionScheme !== undefined ? (input.partitionScheme?.trim() ?? null) : null,
      espIdfVersion: input.espIdfVersion !== undefined ? (input.espIdfVersion?.trim() ?? null) : null,
      espMatterVersion: input.espMatterVersion !== undefined ? (input.espMatterVersion?.trim() ?? null) : null,
      active: true,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapHardwareRevisionRowToDto(created);
    await this.auditService.record({
      action: 'hardwareRevision.create',
      result: 'success',
      targetType: 'hardware_revision',
      targetId: dto.id,
      metadata: { productId: dto.productId, code: dto.code },
    });
    return dto;
  }

  async update(id: string, input: UpdateHardwareRevisionDto): Promise<HardwareRevisionDto> {
    if (input.productId !== undefined || input.code !== undefined) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'IMMUTABLE_FIELD',
        'Hardware revision productId and code are immutable after creation',
      );
    }

    const existing = await this.hardwareRevisionsRepository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Hardware revision not found');
    }

    const activeChanging = input.active !== undefined && input.active !== existing.active;

    const updated = await this.hardwareRevisionsRepository.updateById(id, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.chip !== undefined ? { chip: input.chip?.trim() ?? null } : {}),
      ...(input.flashSize !== undefined ? { flashSize: input.flashSize } : {}),
      ...(input.partitionScheme !== undefined ? { partitionScheme: input.partitionScheme?.trim() ?? null } : {}),
      ...(input.espIdfVersion !== undefined ? { espIdfVersion: input.espIdfVersion?.trim() ?? null } : {}),
      ...(input.espMatterVersion !== undefined ? { espMatterVersion: input.espMatterVersion?.trim() ?? null } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      updatedAt: new Date(),
    });

    const dto = mapHardwareRevisionRowToDto(updated);
    await this.auditService.record({
      action: activeChanging ? 'hardwareRevision.statusChange' : 'hardwareRevision.update',
      result: 'success',
      targetType: 'hardware_revision',
      targetId: dto.id,
      metadata: activeChanging ? { from: existing.active, to: dto.active } : { name: dto.name },
    });
    return dto;
  }
}
