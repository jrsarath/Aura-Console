import { createReadStream, existsSync, mkdirSync } from 'fs';
import { readdir, stat, appendFile } from 'fs/promises';
import { join } from 'path';
import { logger } from '@utils/logger';
import { FIRMWARE_DIR } from '@config';
import FirmwareModel, { IFirmware } from '@models/firmware.model';
import DownloadModel from '@models/download.model';

export interface FirmwareEntry {
  device: string; // e.g. 'climate'
  hardwareRevision?: string | null; // hardware revision string
  filename: string; // basename of a file
  path: string; // absolute path
  size?: number;
}

export default class OTAService {
  private baseDir: string;
  private logDir: string;

  constructor() {
    // baseDir is project-root/firmware by default
    this.baseDir = join(__dirname, '..', '..', FIRMWARE_DIR);
    // logs will be stored inside the firmware folder under `logs`
    this.logDir = join(this.baseDir, 'logs');

    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true });
    }
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  // List firmware entries for a device. If hardwareRevision is provided, prefer scanning device/<hardwareRevision>/*
  public async listVersions(device: string, hardwareRevision?: string | null): Promise<FirmwareEntry[]> {
    const deviceDir = join(this.baseDir, device);
    if (!existsSync(deviceDir)) return [];

    const entries: FirmwareEntry[] = [];

    // If hardwareRevision is provided, try scanning the device/<hardwareRevision > first
    if (hardwareRevision) {
      const hrDir = join(deviceDir, hardwareRevision);
      if (existsSync(hrDir)) {
        try {
          const files = await readdir(hrDir);
          for (const file of files) {
            const p = join(hrDir, file);
            try {
              const s = await stat(p);
              if (s.isFile() && file.toLowerCase().endsWith('.bin')) {
                entries.push({ device, hardwareRevision, filename: file, path: p, size: s.size });
              }
            } catch (err) {
              logger.error(`Failed to stat file ${p}: ${err}`);
            }
          }
        } catch (err) {
          logger.error(`Failed to read hardware revision directory ${hrDir}: ${err}`);
        }
        // Sort and return
        return entries.sort((a, b) => this.compareVersionStrings(b.hardwareRevision || '', a.hardwareRevision || ''));
      }
    }

    // Otherwise, scan the top-level device directory for files and subfolders (legacy or multiple revisions)
    let dirents: string[] = [];
    try {
      dirents = await readdir(deviceDir, { withFileTypes: true } as any);
    } catch (err) {
      logger.error(`Failed to read device directory ${deviceDir}: ${err}`);
      return [];
    }

    for (const d of dirents) {
      const name = (d as any).name;
      const p = join(deviceDir, name);
      try {
        if ((d as any).isFile && name.toLowerCase().endsWith('.bin')) {
          const s = await stat(p);
          entries.push({ device, hardwareRevision: null, filename: name, path: p, size: s.size });
        } else if ((d as any).isDirectory) {
          // treat as hardwareRevision folder
          let filesInside: string[] = [];
          try {
            filesInside = await readdir(p);
          } catch (err) {
            logger.error(`Failed reading revision dir ${p}: ${err}`);
            continue;
          }
          for (const file of filesInside) {
            if (!file.toLowerCase().endsWith('.bin')) continue;
            const fp = join(p, file);
            try {
              const s = await stat(fp);
              entries.push({ device, hardwareRevision: name, filename: file, path: fp, size: s.size });
            } catch (err) {
              logger.error(`Failed to stat file ${fp}: ${err}`);
            }
          }
        }
      } catch (err) {
        logger.error(`Failed to process entry ${p}: ${err}`);
      }
    }

    // Sort entries: prefer matching hardwareRevision if provided, otherwise sort by hardwareRevision (lexicographic)
    entries.sort((a, b) => this.compareVersionStrings(b.hardwareRevision || '', a.hardwareRevision || ''));
    return entries;
  }

  // Find the latest firmware for a device (optionally for a specific hardwareRevision)
  public async findLatest(device: string, hardwareRevision?: string | null): Promise<FirmwareEntry | null> {
    const versions = await this.listVersions(device, hardwareRevision || undefined);
    return versions.length ? versions[0] : null;
  }

  // Return a read stream for the firmware file
  public createReadStream(entry: FirmwareEntry) {
    return createReadStream(entry.path);
  }

  // Append a download log line with useful fields to file and DB
  public async logDownload(
    device: string,
    hardwareRevision: string | null,
    filename: string | undefined,
    clientIp: string,
    userAgent?: string,
    headers?: any,
    size?: number,
    durationMs?: number,
    status: 'success' | 'failed' = 'success',
    errorMessage?: string | null,
  ) {
    const now = new Date();
    const logfile = join(this.logDir, `${device}.log`);

    // Write to a text log (best-effort)
    try {
      const line = `${now.toISOString()} device=${device} hw=${hardwareRevision || 'unknown'} filename=${filename || 'unknown'} ip=${clientIp} ua="${
        userAgent || ''
      }" status=${status} size=${size ?? ''} durationMs=${durationMs ?? ''} error="${errorMessage || ''}`;
      const singleLine = `${line}\n`;
      await appendFile(logfile, singleLine, { encoding: 'utf8' });
    } catch (err) {
      logger.error(`Failed to append firmware download log to file: ${err}`);
    }

    // Write to DB (best-effort)
    try {
      await DownloadModel.create({
        device,
        hardwareRevision: hardwareRevision || null,
        firmware: null,
        filename: filename || 'unknown',
        version: null,
        clientIp: clientIp || null,
        userAgent: userAgent || null,
        headers: headers || {},
        size: size,
        durationMs: durationMs,
        status,
        errorMessage: errorMessage || null,
      });
    } catch (err) {
      logger.error(`Failed to append firmware download log to DB: ${err}`);
    }
  }

  // Register firmware metadata to DB (a script will call the model directly in the script)
  public async registerFirmwareToDB(device: string, filename: string, hardwareRevision?: string | null, size?: number, path?: string) {
    try {
      const existing = await FirmwareModel.findOne({ device, filename });
      if (existing) {
        return existing as IFirmware;
      }
      const doc = await FirmwareModel.create({ device, filename, hardwareRevision, size, path });
      return doc as IFirmware;
    } catch (err) {
      logger.error(`Failed to register firmware to DB: ${err}`);
      throw err;
    }
  }

  // Compare two version strings - supports simple semantic versions like 1.2.3 (and also simple lexicographic hardware revisions)
  private compareVersionStrings(a?: string | null, b?: string | null): number {
    if (!a && !b) return 0;
    if (!a) return -1;
    if (!b) return 1;

    // Split on non-numeric characters and dots
    const pa = String(a)
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map(s => parseInt(s, 10));
    const pb = String(b)
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map(s => parseInt(s, 10));
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const na = pa[i] || 0;
      const nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    // fallback to string compare
    return String(a).localeCompare(String(b));
  }
}
