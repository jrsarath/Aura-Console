import { Controller, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';
import OTAService from '@modules/ota/ota.service';
import type { FirmwareEntry } from '@modules/ota/ota.service';
import { logger } from '@utils/logger';
import { assertSafePathSegment } from '@utils/safe-path';
import { getClientIp, getUserAgent, pickDiagnosticHeaders } from '@utils/request.util';

/**
 * Device-facing OTA endpoints.
 *
 * These routes are deliberately unauthenticated: an ESP32 in the field has no operator session,
 * and requiring one would break every deployed device. The trade-off is documented in the README and
 * `AGENTS.md`, and it is mitigated rather than ignored — every path component is validated as a single
 * segment before it reaches the filesystem, containment is enforced again inside `OTAService`, requests
 * are rate limited per client address, client-visible errors never mention a filesystem path, and the
 * download record is written with a fixed set of diagnostic fields only. Device authentication is
 * future work; it is not implemented here.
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

  /**
   * Route is `/aura/:device/versions`, so it can never carry a hardware revision: the extra path
   * segment that the previous `@Param('hardware')` read was always `undefined`, which is why the
   * response still reports `hardwareRevision: null`.
   */
  @Get(':device/versions')
  public async getVersions(@Param('device') device: string) {
    const resolvedDevice = assertSafePathSegment(String(device || 'climate'), 'Invalid device name');

    const versions = await this.otaService.listVersions(resolvedDevice);
    const payload = versions.map(version => ({
      hardwareRevision: version.hardwareRevision,
      filename: version.filename,
      size: version.size,
    }));

    return { device: resolvedDevice, hardwareRevision: null, versions: payload };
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
    const device = assertSafePathSegment(String(deviceParam || 'climate'), 'Invalid device name');
    const hardwareRevision = hardwareParam ? assertSafePathSegment(hardwareParam, 'Invalid hardware revision') : null;
    const file = requestedFile ? assertSafePathSegment(requestedFile, 'Invalid firmware filename') : null;

    // If hardwareRevision is missing treat it as request for latest across device (legacy behavior).
    const hw = hardwareRevision || null;

    let entry: FirmwareEntry | null = null;

    if (file) {
      // Find file for device and hardware revision (if provided).
      const versions = await this.otaService.listVersions(device, hw || undefined);
      entry = versions.find(version => version.filename === file && (hw ? version.hardwareRevision === hw : true)) ?? null;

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

    // Logging is best-effort and must never delay the response. Only the allowlisted diagnostic
    // headers are recorded — the raw header set used to be stored, including cookies and
    // authorization headers sent to this unauthenticated endpoint.
    this.otaService
      .logDownload(
        device,
        entry.hardwareRevision || null,
        String(entry.filename),
        getClientIp(res.req),
        getUserAgent(res.req),
        pickDiagnosticHeaders(res.req.headers),
        entry.size,
      )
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
