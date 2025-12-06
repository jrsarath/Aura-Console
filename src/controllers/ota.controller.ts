import { NextFunction, Request, Response } from 'express';
import OTAService from '@services/ota.service';
import { logger } from '@utils/logger';

class OTAController {
  public otaService = new OTAService();

  // Return available firmware entries for a device/hardware revision
  public getVersions() {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const device = String(req.params.device || 'climate');
        const hw = req.params.hardware as string | undefined; // renamed param
        const versions = await this.otaService.listVersions(device, hw || undefined);
        const payload = versions.map(v => ({ hardwareRevision: v.hardwareRevision, filename: v.filename, size: v.size }));
        res.json({ device, hardwareRevision: hw || null, versions: payload });
      } catch (error) {
        next(error);
      }
    };
  }

  /**
   * Handle GET request for firmware files.
   * URL formats supported:
   * - /aura/:device/:hardware -> latest firmware for that hardware rev
   * - /aura/:device/:hardware/:filename -> specific firmware file for that hardware rev
   */
  public getFirmware() {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const device = String(req.params.device || 'climate');
        const hardwareRevision = req.params.hardware as string | undefined; // using :hardware param
        const requestedFile = req.params.file as string | undefined; // optional filename

        // If hardwareRevision is missing treat it as request for latest across device (legacy behavior)
        const hw = hardwareRevision || null;

        let entry: any = null;

        if (requestedFile) {
          // find file for device and hardware revision (if provided)
          const versions = await this.otaService.listVersions(device, hw || undefined);
          entry = versions.find((v: any) => v.filename === requestedFile && (hw ? v.hardwareRevision === hw : true)) || null;
          if (!entry) {
            res.status(404).json({ message: 'Requested firmware file not found' });
            return;
          }
        } else {
          // serve latest for device/hardwareRevision
          entry = await this.otaService.findLatest(device, hw || undefined);
          if (!entry) {
            res.status(404).json({ message: 'No firmware available for device/hardware revision' });
            return;
          }
        }

        const clientIp = req.ip || (req.headers['x-forwarded-for'] as string) || req.connection?.remoteAddress || 'unknown';
        const userAgent = req.headers['user-agent'] as string | undefined;

        this.otaService
          .logDownload(device, entry.hardwareRevision || null, String(entry.filename), String(clientIp), userAgent, req.headers, entry.size)
          .catch(err => logger.error(`logDownload error: ${err}`));

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Device', device);
        res.setHeader('X-Device-HW-Revision', entry.hardwareRevision || 'unknown');
        res.setHeader('X-Firmware-Name', entry.filename);

        const stream = this.otaService.createReadStream(entry);
        stream.on('error', err => {
          logger.error(`Error streaming firmware ${entry.path}: ${err}`);
          if (!res.headersSent) res.status(500).end('Failed to stream firmware');
        });
        stream.pipe(res);
      } catch (error) {
        next(error);
      }
    };
  }
}

export default OTAController;
