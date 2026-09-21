import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import FirmwareInventoryService from '@modules/firmware/firmware-inventory.service';
import DownloadAnalyticsService from '@modules/logs/download-analytics.service';
import AuditService from '@modules/audit/audit.service';
import SignatureModel from '@modules/signing/signature.model';
import { createReadStream } from 'fs';
import { Response } from 'express';
import { logger } from '@utils/logger';
import { parsePagination, toPage } from '@utils/pagination';
import { getClientIp } from '@utils/request.util';
import { Req, Res } from '@nestjs/common';
import { Request } from 'express';

/**
 * Firmware inventory: devices, artifacts, and operator-initiated downloads.
 *
 * The inventory is a filesystem scan merged with signature metadata from MongoDB. Filtering happens in
 * memory because the tree is small (tens of artifacts); pagination is applied after the merge so that a
 * page always reflects the full filtered set.
 *
 * Every route declares its capability and is covered by `CapabilityGuard`, which fails closed when a
 * route forgets to declare one.
 */
@Controller('api/admin')
@UseGuards(CapabilityGuard)
export class FirmwareController {
  constructor(
    private readonly inventory: FirmwareInventoryService,
    private readonly downloadAnalytics: DownloadAnalyticsService,
    private readonly auditService: AuditService,
  ) {}

  @Get('devices')
  @RequireCapability('devices:read')
  public async listDevices() {
    const [devices, downloadSummaries] = await Promise.all([this.inventory.listDevices(), this.downloadAnalytics.aggregateByDevice()]);

    return {
      items: devices.map(device => ({
        ...device,
        downloads: downloadSummaries.get(device.device) ?? {
          device: device.device,
          downloadCount: 0,
          failedCount: 0,
          lastDownloadAt: null,
        },
      })),
    };
  }

  @Get('firmwares')
  @RequireCapability('firmwares:read')
  public async list(@Req() req: Request) {
    const { device, hardwareRevision, search } = req.query as Record<string, string | undefined>;

    const records = await this.inventory.listFirmware({ device, hardwareRevision, search });

    // One query for every signature on the page rather than one per artifact.
    const signatures = await SignatureModel.find({ firmwareId: { $in: records.map(record => record.id) } }).lean();
    const signatureByFirmware = new Map(
      signatures.map(signature => [
        signature.firmwareId,
        {
          algorithm: signature.algorithm,
          keyFingerprint: signature.keyFingerprint,
          artifactSha256: signature.artifactSha256,
          signedByEmail: signature.signedByEmail ?? null,
          createdAt: signature.createdAt instanceof Date ? signature.createdAt.toISOString() : String(signature.createdAt),
        },
      ]),
    );

    const items = records.map(record => ({ ...record, signature: signatureByFirmware.get(record.id) ?? null }));

    const pagination = parsePagination(req.query as { page?: unknown; pageSize?: unknown });
    return toPage(items.slice(pagination.skip, pagination.skip + pagination.pageSize), items.length, pagination);
  }

  /**
   * Streams an artifact to an authenticated operator, so a release can be flashed by hand without
   * shell access to the server. Audited: firmware leaving the server is exactly the kind of event the
   * trail needs to capture.
   */
  @Get('firmwares/:id/download')
  @RequireCapability('firmwares:read')
  public async download(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const { record, absolutePath } = await this.inventory.resolveById(id);

    await this.auditService.record({
      action: 'firmware.download',
      ...this.auditService.context(req),
      targetType: 'firmware',
      targetId: record.relativePath,
      metadata: { size: record.size, clientIp: getClientIp(req) },
    });

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${record.filename.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Firmware-Name', record.filename);

    const stream = createReadStream(absolutePath);
    stream.on('error', error => {
      logger.error(`Failed to stream firmware ${record.relativePath}: ${error}`);
      if (!res.headersSent) res.status(500).end('Failed to stream firmware');
      else res.destroy();
    });

    stream.pipe(res);
  }
}

export default FirmwareController;
