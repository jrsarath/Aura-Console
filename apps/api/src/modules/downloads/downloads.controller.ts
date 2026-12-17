import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RequireCapability } from '@/common/auth/rbac';
import { DownloadStatsQueryDto, ListDownloadsQueryDto, UploadFirmwareDto } from './downloads.dto';
import { DownloadsService } from './downloads.service';

@Controller('api/admin')
export class DownloadsController {
  constructor(private readonly downloadsService: DownloadsService) {}

  @Get('downloads')
  @RequireCapability('downloads:read')
  async listDownloads(@Query() query: ListDownloadsQueryDto) {
    return this.downloadsService.listDownloads({
      device: query.device,
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get('downloads/stats')
  @RequireCapability('downloads:read')
  async getStats(@Query() query: DownloadStatsQueryDto) {
    return this.downloadsService.getStats(query.days ?? 30);
  }

  @Get('firmware-devices')
  @RequireCapability('firmwares:read')
  async listFirmwareDevices() {
    return this.downloadsService.listFirmwareDevices();
  }

  @Get('firmwares')
  @RequireCapability('firmwares:read')
  async listFirmwares() {
    return this.downloadsService.listFirmwareFiles();
  }

  /** ★22 Quarantined firmware binary upload into FIRMWARE_DIR. */
  @Post('firmwares/upload')
  @RequireCapability('firmwares:upload')
  @HttpCode(HttpStatus.CREATED)
  async uploadFirmware(@Body() body: UploadFirmwareDto) {
    return this.downloadsService.uploadFirmwareWithQuarantine(body);
  }

  @Get('firmwares/:id/download')
  @RequireCapability('firmwares:read')
  downloadFirmware(@Param('id') id: string, @Req() req: Request, @Res() res: Response): void {
    const resolved = this.downloadsService.resolveByFirmwareId(id);
    this.downloadsService.streamFirmware(resolved, req, res, false);
  }
}
