import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  CreateFirmwareReleaseDto,
  ListFirmwareReleasesQueryDto,
  UpdateFirmwareReleaseDto,
} from './firmware-releases.dto';
import { FirmwareReleasesService } from './firmware-releases.service';

@Controller('api/admin/firmware-releases')
export class FirmwareReleasesController {
  constructor(private readonly firmwareReleasesService: FirmwareReleasesService) {}

  @Get()
  @RequireCapability('firmware-releases:read')
  async list(@Query() query: ListFirmwareReleasesQueryDto) {
    return this.firmwareReleasesService.list({
      productId: query.productId,
      status: query.status,
      channel: query.channel,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('firmware-releases:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    const release = await this.firmwareReleasesService.findById(id);
    if (!release) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    return release;
  }

  @Get(':id/readiness')
  @RequireCapability('firmware-releases:read')
  async readiness(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    return this.firmwareReleasesService.getReadinessById(id);
  }

  @Get(':id/devices')
  @RequireCapability('firmware-releases:read')
  async devices(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    return this.firmwareReleasesService.listDevicesOnRelease(id);
  }

  @Post()
  @RequireCapability('firmware-releases:write')
  async create(@Body() body: CreateFirmwareReleaseDto) {
    return this.firmwareReleasesService.create(body);
  }

  @Patch(':id')
  @RequireCapability('firmware-releases:write')
  async update(@Param('id') id: string, @Body() body: UpdateFirmwareReleaseDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    return this.firmwareReleasesService.update(id, body);
  }
}
