import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  CreateManufacturingBatchDto,
  ListManufacturingBatchesQueryDto,
  UpdateManufacturingBatchDto,
} from './manufacturing-batches.dto';
import { ManufacturingBatchesService } from './manufacturing-batches.service';

@Controller('api/admin/manufacturing-batches')
export class ManufacturingBatchesController {
  constructor(private readonly manufacturingBatchesService: ManufacturingBatchesService) {}

  @Get()
  @RequireCapability('manufacturing-batches:read')
  async list(@Query() query: ListManufacturingBatchesQueryDto) {
    return this.manufacturingBatchesService.list({
      productId: query.productId,
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('manufacturing-batches:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }
    const batch = await this.manufacturingBatchesRepositoryOrService(id);
    if (!batch) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }
    return batch;
  }

  private manufacturingBatchesRepositoryOrService(id: string) {
    return this.manufacturingBatchesService.findById(id);
  }

  @Post()
  @RequireCapability('manufacturing-batches:write')
  async create(@Body() body: CreateManufacturingBatchDto) {
    return this.manufacturingBatchesService.create(body);
  }

  @Patch(':id')
  @RequireCapability('manufacturing-batches:write')
  async update(@Param('id') id: string, @Body() body: UpdateManufacturingBatchDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }
    return this.manufacturingBatchesService.update(id, body);
  }
}
