import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  CreateHardwareRevisionDto,
  ListHardwareRevisionsQueryDto,
  UpdateHardwareRevisionDto,
} from './hardware-revisions.dto';
import { HardwareRevisionsService } from './hardware-revisions.service';

@Controller('api/admin/hardware-revisions')
export class HardwareRevisionsController {
  constructor(private readonly hardwareRevisionsService: HardwareRevisionsService) {}

  @Get()
  @RequireCapability('hardware-revisions:read')
  async list(@Query() query: ListHardwareRevisionsQueryDto) {
    return this.hardwareRevisionsService.list({
      productId: query.productId,
      active: query.active,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('hardware-revisions:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Hardware revision not found');
    }
    const rev = await this.hardwareRevisionsService.findById(id);
    if (!rev) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Hardware revision not found');
    }
    return rev;
  }

  @Post()
  @RequireCapability('hardware-revisions:write')
  async create(@Body() body: CreateHardwareRevisionDto) {
    return this.hardwareRevisionsService.create(body);
  }

  @Patch(':id')
  @RequireCapability('hardware-revisions:write')
  async update(@Param('id') id: string, @Body() body: UpdateHardwareRevisionDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Hardware revision not found');
    }
    return this.hardwareRevisionsService.update(id, body);
  }
}
