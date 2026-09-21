import { Controller, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';
import OTAService from '@modules/ota/ota.service';
import { logger } from '@utils/logger';

/**
 * Device-facing OTA endpoints.
 *
 * The response contract is unchanged and is what devices depend on: the artifact is streamed with
 * `application/octet-stream`, an attachment filename, `no-cache`, and the `X-Device`,
 * `X-Device-HW-Revision` and `X-Firmware-Name` headers. A missing artifact answers 404 with
 * `{ message }` rather than throwing, so the body shape is identical to before.
 *
 * Route order is load-bearing and preserved: `versions` is declared before the `:hardware` route so
 * that `/aura/climate/versions` is not captured as a hardware revision. The optional `:file` segment
 * remains supported, which is why this module requires Express 4 (`:file?`) rather than Express 5's
 * separate `{/:file}` syntax.
 */
@Controller('aura')
export class OTAController {
  constructor(private readonly otaService: OTAService) {}

  @Get(':device/versions')
  public async getVersions(@Param('device') device: string, @Param('hardware') hardware: string | undefined) {
    const resolvedDevice = String(device || 'climate');
    const hw = hardware as string | undefined;

    const versions = await this.otaService.listVersions(resolvedDevice, hw || undefined);
    const payload = versions.map(version => ({
      hardwareRevision: version.hardwareRevision,
      filename: version.filename,
      size: version.size,
    }));

    return { device: resolvedDevice, hardwareRevision: hw || null, versions: payload };
  }

  /**
   * Streams firmware.
   * URL formats supported:
   * - /aura/:device/:hardware -> latest firmware for that hardware rev
   * - /aura/:device/:hardware/:file -> specific firmware file for that hardware rev
   *
   * `@Res()` is used without `passthrough` because the body is a file stream, not a serialised value;
   * the controller therefore owns the status and headers exactly as it did before.
   */
  @Get(':device/:hardware/:file?')
  public async getFirmware(
    @Param('device') deviceParam: string,
    @Param('hardware') hardwareParam: string | undefined,
    @Param('file') requestedFile: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const device = String(deviceParam || 'climate');
    const hardwareRevision = hardwareParam as string | undefined;

    // If hardwareRevision is missing treat it as request for latest across device (legacy behavior).
    const hw = hardwareRevision || null;

    let entry: Awaited<ReturnType<OTAService['findLatest']>> = null;

    if (requestedFile) {
      // Find file for device and hardware revision (if provided).
      const versions = await this.otaService.listVersions(device, hw || undefined);
      entry = versions.find(version => version.filename === requestedFile && (hw ? version.hardwareRevision === hw : true)) ?? null;

      if (!entry) {
        res.status(404).json({ message: 'Requested firmware file not found' });
        return;
      }
    } else {
      // Serve latest for device/hardwareRevision.
      entry = await this.otaService.findLatest(device, hw || undefined);
      if (!entry) {
        res.status(404).json({ message: 'No firmware available for device/hardware revision' });
        return;
      }
    }

    const clientIp = (res.req.ip as string) || (res.req.headers['x-forwarded-for'] as string) || res.req.socket?.remoteAddress || 'unknown';
    const userAgent = res.req.headers['user-agent'] as string | undefined;

    // Logging is best-effort and must never delay the response.
    this.otaService
      .logDownload(device, entry.hardwareRevision || null, String(entry.filename), String(clientIp), userAgent, res.req.headers, entry.size)
      .catch(error => logger.error(`logDownload error: ${error}`));

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Device', device);
    res.setHeader('X-Device-HW-Revision', entry.hardwareRevision || 'unknown');
    res.setHeader('X-Firmware-Name', entry.filename);

    const stream = this.otaService.createReadStream(entry);
    stream.on('error', error => {
      logger.error(`Error streaming firmware ${entry.path}: ${error}`);
      if (!res.headersSent) res.status(500).end('Failed to stream firmware');
    });
    stream.pipe(res);
  }
}

export default OTAController;
