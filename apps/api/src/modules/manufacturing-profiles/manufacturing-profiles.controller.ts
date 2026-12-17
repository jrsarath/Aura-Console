import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  CreateManufacturingProfileDto,
  ListManufacturingProfilesQueryDto,
  UpdateManufacturingProfileDto,
} from './manufacturing-profiles.dto';
import { ManufacturingProfilesService } from './manufacturing-profiles.service';

@Controller('api/admin/manufacturing-profiles')
export class ManufacturingProfilesController {
  constructor(private readonly manufacturingProfilesService: ManufacturingProfilesService) {}

  @Get()
  @RequireCapability('manufacturing-profiles:read')
  async list(@Query() query: ListManufacturingProfilesQueryDto) {
    return this.manufacturingProfilesService.list({
      productId: query.productId,
      hardwareRevisionId: query.hardwareRevisionId,
      active: query.active,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('manufacturing-profiles:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing profile not found');
    }
    const profile = await this.manufacturingProfilesService.findById(id);
    if (!profile) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing profile not found');
    }
    return profile;
  }

  @Post()
  @RequireCapability('manufacturing-profiles:write')
  async create(@Body() body: CreateManufacturingProfileDto) {
    return this.manufacturingProfilesService.create(body);
  }

  @Patch(':id')
  @RequireCapability('manufacturing-profiles:write')
  async update(@Param('id') id: string, @Body() body: UpdateManufacturingProfileDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing profile not found');
    }
    return this.manufacturingProfilesService.update(id, body);
  }
}
