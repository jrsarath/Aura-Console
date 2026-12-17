import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  BulkImportDevicesDto,
  BulkImportQueryDto,
  CreateDeviceDto,
  ListDevicesQueryDto,
  UpdateDeviceDto,
} from './devices.dto';
import { DevicesService } from './devices.service';

@Controller('api/admin')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get('devices')
  @RequireCapability('devices:read')
  async list(@Query() query: ListDevicesQueryDto) {
    return this.devicesService.list({
      status: query.status,
      productId: query.productId,
      manufacturingBatchId: query.manufacturingBatchId,
      provisioningStatus: query.provisioningStatus,
      commissioningStatus: query.commissioningStatus,
      q: query.q,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get('devices/:id')
  @RequireCapability('devices:read')
  async getOne(@Param('id') id: string) {
    const device = await this.devicesService.findByRef(id);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Device not found');
    }
    return device;
  }

  @Post('devices')
  @RequireCapability('devices:write')
  async create(@Body() body: CreateDeviceDto) {
    return this.devicesService.create(body);
  }

  @Patch('devices/:id')
  @RequireCapability('devices:write')
  async update(@Param('id') id: string, @Body() body: UpdateDeviceDto) {
    return this.devicesService.update(id, body);
  }

  @Get('devices/:id/timeline')
  @RequireCapability('devices:read')
  async timeline(@Param('id') id: string) {
    return this.devicesService.getTimeline(id);
  }

  @Post('manufacturing-batches/:id/devices/import')
  @RequireCapability('devices:write')
  async bulkImport(
    @Param('id') batchId: string,
    @Query() query: BulkImportQueryDto,
    @Body() body: BulkImportDevicesDto,
  ) {
    if (!isUuid(batchId)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }
    return this.devicesService.bulkImportToBatch(batchId, body, Boolean(query.dryRun));
  }
}
