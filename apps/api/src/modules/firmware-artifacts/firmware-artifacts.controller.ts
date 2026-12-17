import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import { ImportFirmwareArtifactDto, ListFirmwareArtifactsQueryDto } from './firmware-artifacts.dto';
import { FirmwareArtifactsService } from './firmware-artifacts.service';

@Controller('api/admin/firmware-artifacts')
export class FirmwareArtifactsController {
  constructor(private readonly firmwareArtifactsService: FirmwareArtifactsService) {}

  @Get()
  @RequireCapability('firmware-artifacts:read')
  async list(@Query() query: ListFirmwareArtifactsQueryDto) {
    return this.firmwareArtifactsService.list({
      deviceTarget: query.deviceTarget,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('firmware-artifacts:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware artifact not found');
    }
    const artifact = await this.firmwareArtifactsService.findByIdDeep(id);
    if (!artifact) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware artifact not found');
    }
    return artifact;
  }

  @Post('import')
  @RequireCapability('firmware-artifacts:write')
  async importArtifact(@Body() body: ImportFirmwareArtifactDto) {
    return this.firmwareArtifactsService.importArtifact(body);
  }
}
