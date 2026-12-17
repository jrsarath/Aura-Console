import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  PRODUCT_CODE_PATTERN,
  type PaginatedResponse,
  type ProductDto,
  type ProductStatus,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import type { CreateProductDto, UpdateProductDto } from './products.dto';
import { deriveProductSlug, mapProductRowToDto } from './products.mapper';
import { ProductsRepository } from './products.repository';

@Injectable()
export class ProductsService {
  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<ProductDto | null> {
    const row = await this.productsRepository.findById(id);
    return row ? mapProductRowToDto(row) : null;
  }

  async list(params: { status?: ProductStatus; limit?: number; cursor?: string }): Promise<PaginatedResponse<ProductDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.productsRepository.list({ status: params.status, cursor: cursor ?? undefined }, limit + 1);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapProductRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: CreateProductDto): Promise<ProductDto> {
    const code = input.code.trim().toUpperCase();
    if (!PRODUCT_CODE_PATTERN.test(code)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid product code');
    }

    const name = input.name.trim();
    const slug = deriveProductSlug(name);
    if (!slug) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Product name must contain alphanumeric characters');
    }

    const now = new Date();
    const created = await this.productsRepository.create({
      id: generateUuidV7(),
      code,
      name,
      slug,
      description: input.description !== undefined ? (input.description?.trim() ?? null) : null,
      status: 'active',
      matterVendorId: input.matterVendorId ?? null,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapProductRowToDto(created);
    await this.auditService.record({
      action: 'product.create',
      result: 'success',
      targetType: 'product',
      targetId: dto.id,
      metadata: { code: dto.code, slug: dto.slug },
    });

    return dto;
  }

  async update(id: string, input: UpdateProductDto): Promise<ProductDto> {
    if (input.code !== undefined || input.slug !== undefined) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'IMMUTABLE_FIELD',
        'Product code and slug are immutable after creation',
      );
    }

    const existing = await this.productsRepository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Product not found');
    }

    const statusChanging = input.status !== undefined && input.status !== existing.status;

    const updated = await this.productsRepository.updateById(id, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() ?? null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.matterVendorId !== undefined ? { matterVendorId: input.matterVendorId } : {}),
      updatedAt: new Date(),
    });

    const dto = mapProductRowToDto(updated);
    await this.auditService.record({
      action: statusChanging ? 'product.statusChange' : 'product.update',
      result: 'success',
      targetType: 'product',
      targetId: dto.id,
      metadata: statusChanging ? { from: existing.status, to: dto.status } : { name: dto.name },
    });

    return dto;
  }
}
