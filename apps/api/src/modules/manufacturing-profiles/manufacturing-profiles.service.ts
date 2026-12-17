import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type ManufacturingProfileDto,
  type PaginatedResponse,
  type ProfileEspMatterConfigDto,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { HardwareRevisionsRepository } from '@/modules/hardware-revisions/hardware-revisions.repository';
import { ProductsRepository } from '@/modules/products/products.repository';
import type {
  CreateManufacturingProfileDto,
  ProfileEspMatterInputDto,
  UpdateManufacturingProfileDto,
} from './manufacturing-profiles.dto';
import { mapManufacturingProfileRowToDto } from './manufacturing-profiles.mapper';
import { ManufacturingProfilesRepository } from './manufacturing-profiles.repository';

function normalizeEspMatter(input: ProfileEspMatterInputDto | null | undefined): ProfileEspMatterConfigDto | null {
  if (!input) return null;
  return {
    credentialProfile: input.credentialProfile ?? 'development',
    ...(input.manufacturingPartitionLabel !== undefined
      ? { manufacturingPartitionLabel: input.manufacturingPartitionLabel }
      : {}),
  };
}

@Injectable()
export class ManufacturingProfilesService {
  constructor(
    private readonly manufacturingProfilesRepository: ManufacturingProfilesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<ManufacturingProfileDto | null> {
    const row = await this.manufacturingProfilesRepository.findById(id);
    return row ? mapManufacturingProfileRowToDto(row) : null;
  }

  async list(params: {
    productId?: string;
    hardwareRevisionId?: string;
    active?: boolean;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<ManufacturingProfileDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.manufacturingProfilesRepository.list(
      {
        productId: params.productId,
        hardwareRevisionId: params.hardwareRevisionId,
        active: params.active,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapManufacturingProfileRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: CreateManufacturingProfileDto): Promise<ManufacturingProfileDto> {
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

    const now = new Date();
    const created = await this.manufacturingProfilesRepository.create({
      id: generateUuidV7(),
      productId: input.productId,
      hardwareRevisionId: input.hardwareRevisionId,
      name: input.name.trim(),
      description: input.description !== undefined ? (input.description?.trim() ?? null) : null,
      provisioningProvider: input.provisioningProvider ?? null,
      firmwareReference: input.firmwareReference ?? null,
      matter: input.matter ?? null,
      tooling: input.tooling ?? null,
      commissioning: input.commissioning ?? null,
      espMatter: normalizeEspMatter(input.espMatter),
      active: true,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapManufacturingProfileRowToDto(created);
    await this.auditService.record({
      action: 'manufacturingProfile.create',
      result: 'success',
      targetType: 'manufacturing_profile',
      targetId: dto.id,
      metadata: { productId: dto.productId, hardwareRevisionId: dto.hardwareRevisionId, name: dto.name },
    });
    return dto;
  }

  async update(id: string, input: UpdateManufacturingProfileDto): Promise<ManufacturingProfileDto> {
    if (input.productId !== undefined || input.hardwareRevisionId !== undefined) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'IMMUTABLE_FIELD',
        'Manufacturing profile productId and hardwareRevisionId are immutable after creation',
      );
    }

    const existing = await this.manufacturingProfilesRepository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing profile not found');
    }

    const activeChanging = input.active !== undefined && input.active !== existing.active;

    const updated = await this.manufacturingProfilesRepository.updateById(id, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() ?? null } : {}),
      ...(input.provisioningProvider !== undefined ? { provisioningProvider: input.provisioningProvider } : {}),
      ...(input.firmwareReference !== undefined ? { firmwareReference: input.firmwareReference } : {}),
      ...(input.matter !== undefined ? { matter: input.matter } : {}),
      ...(input.tooling !== undefined ? { tooling: input.tooling } : {}),
      ...(input.commissioning !== undefined ? { commissioning: input.commissioning } : {}),
      ...(input.espMatter !== undefined ? { espMatter: normalizeEspMatter(input.espMatter) } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      updatedAt: new Date(),
    });

    const dto = mapManufacturingProfileRowToDto(updated);
    await this.auditService.record({
      action: activeChanging ? 'manufacturingProfile.statusChange' : 'manufacturingProfile.update',
      result: 'success',
      targetType: 'manufacturing_profile',
      targetId: dto.id,
      metadata: activeChanging ? { from: existing.active, to: dto.active } : { name: dto.name },
    });
    return dto;
  }
}
