import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability } from '@/common/auth/rbac';
import { CreateProvisioningJobDto, ListProvisioningJobsQueryDto } from './provisioning-jobs.dto';
import { ProvisioningJobsService } from './provisioning-jobs.service';

@ApiTags('provisioning-jobs')
@Controller('api/admin/provisioning-jobs')
export class ProvisioningJobsController {
  constructor(private readonly service: ProvisioningJobsService) {}

  @Get()
  @RequireCapability('provisioning-jobs:read')
  list(@Query() query: ListProvisioningJobsQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @RequireCapability('provisioning-jobs:write')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: CreateProvisioningJobDto) {
    return this.service.create(body);
  }

  @Get(':id')
  @RequireCapability('provisioning-jobs:read')
  getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getById(id);
  }

  @Get(':id/attempts')
  @RequireCapability('provisioning-jobs:read')
  async listAttempts(@Param('id', new ParseUUIDPipe()) id: string) {
    const items = await this.service.listAttempts(id);
    return { items };
  }

  @Post(':id/cancel')
  @RequireCapability('provisioning-jobs:write')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.cancel(id);
  }

  @Post(':id/retry')
  @RequireCapability('provisioning-jobs:write')
  @HttpCode(HttpStatus.OK)
  retry(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.retry(id);
  }
}
