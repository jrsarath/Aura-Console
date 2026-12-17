import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RequireCapability } from '@/common/auth/rbac';
import {
  BatchLabelPrintDto,
  CreateLabelPrintJobDto,
  CreateLabelTemplateDto,
  ListLabelPrintJobsQueryDto,
  PreviewLabelDto,
  UpdateLabelTemplateDto,
  UpdateLabelTemplateStatusDto,
} from './labelStudio.dto';
import { LabelStudioService } from './labelStudio.service';

@ApiTags('label-studio')
@Controller('api/admin')
export class LabelStudioController {
  constructor(private readonly service: LabelStudioService) {}

  @Get('label-templates')
  @RequireCapability('label-templates:read')
  async listTemplates() {
    const items = await this.service.listTemplates();
    return { items, allowedVariables: this.service.listAllowedVariables() };
  }

  @Post('label-templates')
  @RequireCapability('label-templates:write')
  @HttpCode(HttpStatus.CREATED)
  createTemplate(@Body() body: CreateLabelTemplateDto) {
    return this.service.createTemplate(body);
  }

  @Get('label-templates/:templateId/versions')
  @RequireCapability('label-templates:read')
  async listVersions(@Param('templateId') templateId: string) {
    const items = await this.service.listTemplateVersions(templateId);
    return { items };
  }

  @Put('label-templates/:templateId')
  @RequireCapability('label-templates:write')
  publishVersion(
    @Param('templateId') templateId: string,
    @Body() body: UpdateLabelTemplateDto,
  ) {
    return this.service.publishNewVersion(templateId, body);
  }

  @Patch('label-templates/:id/status')
  @RequireCapability('label-templates:write')
  updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateLabelTemplateStatusDto,
  ) {
    return this.service.updateTemplateStatus(id, body.status);
  }

  @Post('label-studio/preview')
  @RequireCapability('label-templates:read')
  @HttpCode(HttpStatus.OK)
  preview(@Body() body: PreviewLabelDto) {
    return this.service.preview(body);
  }

  @Get('label-print-jobs')
  @RequireCapability('label-print-jobs:read')
  async listPrintJobs(@Query() query: ListLabelPrintJobsQueryDto) {
    const items = await this.service.listPrintJobs(query.deviceId);
    return { items };
  }

  @Post('label-print-jobs')
  @RequireCapability('label-print-jobs:write')
  @HttpCode(HttpStatus.CREATED)
  createPrintJob(@Body() body: CreateLabelPrintJobDto) {
    return this.service.createPrintJob(body);
  }

  @Post('label-print-jobs/batch')
  @RequireCapability('label-print-jobs:write')
  @HttpCode(HttpStatus.CREATED)
  createBatchPrintJobs(@Body() body: BatchLabelPrintDto) {
    return this.service.createBatchPrintJobs(body);
  }

  @Get('label-print-jobs/:id/artifact')
  @RequireCapability('label-print-jobs:read')
  async downloadArtifact(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const { svg, sha256, filename } = await this.service.getPrintJobArtifact(id);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Artifact-Sha256', sha256);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(svg);
  }
}
