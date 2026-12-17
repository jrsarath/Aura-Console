import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiException } from '@/common/errors/api-exception';
import { clientIp } from '@/common/http/request-context';
import {
  FIXED_RATE_LIMITS,
  RATE_LIMITER,
  type RateLimiterStore,
} from '@/infrastructure/rate-limit/rate-limiter';
import { FirmwareFsService } from '@/infrastructure/storage/firmware-fs';
import { DownloadsService } from '@/modules/downloads/downloads.service';
import { OtaDeploymentsService } from '@/modules/ota-deployments/ota-deployments.service';
import { OtaResultReportDto } from './device-surface.dto';

/**
 * Surface 5 — Unauthenticated Device-Facing Surface (`/aura/**`, Spec §1.3, §4.1).
 * NOTE: `GET :device/versions` MUST be declared before `GET :device/:hardware`.
 */
@Controller('aura')
export class DeviceSurfaceController {
  constructor(
    private readonly firmwareFs: FirmwareFsService,
    private readonly downloadsService: DownloadsService,
    private readonly otaDeploymentsService: OtaDeploymentsService,
    @Inject(RATE_LIMITER) private readonly rateLimiter: RateLimiterStore,
  ) {}

  @Post('ota-result')
  @HttpCode(202)
  async reportOtaResult(
    @Body() body: OtaResultReportDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const decision = this.rateLimiter.consume(FIXED_RATE_LIMITS.otaResult, clientIp(req));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'OTA report rate limit exceeded');
    }

    return this.otaDeploymentsService.recordDeviceReport(body);
  }

  @Get(':device/versions')
  listVersions(@Param('device') device: string) {
    return this.firmwareFs.listVersions(device);
  }

  @Get(':device/:hardware')
  downloadLatest(
    @Param('device') device: string,
    @Param('hardware') hardware: string,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    const resolved = this.firmwareFs.resolveSafeSegments(device, hardware);
    this.downloadsService.streamFirmware(resolved, req, res, true);
  }

  @Get(':device/:hardware/:file')
  downloadSpecific(
    @Param('device') device: string,
    @Param('hardware') hardware: string,
    @Param('file') file: string,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    const resolved = this.firmwareFs.resolveSafeSegments(device, hardware, file);
    this.downloadsService.streamFirmware(resolved, req, res, true);
  }
}
