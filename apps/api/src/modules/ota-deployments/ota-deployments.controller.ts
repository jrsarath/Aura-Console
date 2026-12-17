import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from '@nestjs/common';
import { RequireCapability, type AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import { CreateOtaDeploymentDto, ListOtaDeploymentsQueryDto } from './ota-deployments.dto';
import { OtaDeploymentsService } from './ota-deployments.service';

@Controller('api/admin')
export class OtaDeploymentsController {
  constructor(private readonly otaDeploymentsService: OtaDeploymentsService) {}

  @Get('ota-deployments')
  @RequireCapability('ota-deployments:read')
  async list(@Query() query: ListOtaDeploymentsQueryDto) {
    return this.otaDeploymentsService.list({
      deviceId: query.deviceId,
      firmwareReleaseId: query.firmwareReleaseId,
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get('ota-deployments/:id')
  @RequireCapability('ota-deployments:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    const dep = await this.otaDeploymentsService.findById(id);
    if (!dep) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    return dep;
  }

  @Get('ota-deployments/:id/attempts')
  @RequireCapability('ota-deployments:read')
  async listAttempts(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    return this.otaDeploymentsService.listAttempts(id);
  }

  @Get('ota-attempts/:id')
  @RequireCapability('ota-deployments:read')
  async getAttempt(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA attempt not found');
    }
    const attempt = await this.otaDeploymentsService.findAttemptById(id);
    if (!attempt) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA attempt not found');
    }
    return attempt;
  }

  @Post('ota-deployments')
  @RequireCapability('ota-deployments:write')
  async create(@Body() body: CreateOtaDeploymentDto, @Req() req: AdminAuthenticatedRequest) {
    const operator = req.operator!;
    return this.otaDeploymentsService.create(
      { deviceRef: body.deviceId, firmwareReleaseId: body.firmwareReleaseId },
      { userId: operator.userId, email: operator.email },
    );
  }

  @Post('ota-deployments/:id/cancel')
  @HttpCode(200)
  @RequireCapability('ota-deployments:write')
  async cancel(@Param('id') id: string, @Req() req: AdminAuthenticatedRequest) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    return this.otaDeploymentsService.cancel(id, req.operator!.email);
  }

  @Post('ota-deployments/:id/retry')
  @HttpCode(200)
  @RequireCapability('ota-deployments:write')
  async retry(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    return this.otaDeploymentsService.retry(id);
  }
}
