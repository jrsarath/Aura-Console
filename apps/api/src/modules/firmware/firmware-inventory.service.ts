import { existsSync } from 'fs';
import { Dirent } from 'fs';
import { readdir, stat } from 'fs/promises';
import { join } from 'path';
import { FIRMWARE_DIR } from '@config';
import { HttpException } from '@common/exceptions/http.exception';
import { logger } from '@utils/logger';
import { resolveBaseDir, resolveRelativeWithinBase } from '@utils/safe-path';
import { byVersionDescending } from '@utils/version';

/**
 * Read model over the on-disk firmware tree.
 *
 * Layouts supported (identical to `OTAService`, so the dashboard and `/aura` agree):
 *   firmwares/<device>/<hardwareRevision>/*.bin   preferred
 *   firmwares/<device>/*.bin                      legacy, hardwareRevision = null
 *
 * Firmware is addressed externally by an opaque `firmwareId` (base64url of the path relative to the
 * firmware root). Absolute server paths never reach the browser, and the identifier stays stable if
 * the firmware root moves between hosts.
 *
 * The `logs` directory that `OTAService` writes download logs into lives inside the firmware root, so
 * it is explicitly skipped rather than presented as a device.
 */

const LOG_DIRECTORY_NAME = 'logs';
const MAX_ID_LENGTH = 4096;

export interface FirmwareRecord {
  id: string;
  relativePath: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  size: number;
  modifiedAt: string;
}

export interface FirmwareFilters {
  device?: string;
  hardwareRevision?: string;
  search?: string;
}

export interface DeviceSummary {
  device: string;
  firmwareCount: number;
  revisions: string[];
  latest: FirmwareRecord | null;
  totalBytes: number;
}

export interface FirmwareStats {
  devices: number;
  firmwareFiles: number;
  totalBytes: number;
}

export default class FirmwareInventoryService {
  private readonly baseDir: string;

  constructor(baseDir: string = resolveBaseDir(FIRMWARE_DIR)) {
    this.baseDir = baseDir;
  }

  public getBaseDir(): string {
    return this.baseDir;
  }

  public encodeFirmwareId(relativePath: string): string {
    return Buffer.from(relativePath, 'utf8').toString('base64url');
  }

  /**
   * Decodes and validates a firmware id. Non-canonical encodings are rejected so that one file has
   * exactly one id — otherwise the same artifact could appear under several names in audit records.
   */
  public decodeFirmwareId(firmwareId: unknown): string {
    if (typeof firmwareId !== 'string' || firmwareId.length === 0 || firmwareId.length > MAX_ID_LENGTH) {
      throw new HttpException(400, 'Invalid firmware id');
    }

    let decoded: string;
    try {
      decoded = Buffer.from(firmwareId, 'base64url').toString('utf8');
    } catch {
      throw new HttpException(400, 'Invalid firmware id');
    }

    if (decoded.length === 0 || this.encodeFirmwareId(decoded) !== firmwareId) {
      throw new HttpException(400, 'Invalid firmware id');
    }

    return decoded;
  }

  /** Resolves an id to a record plus the real absolute path, enforcing containment. */
  public async resolveById(firmwareId: unknown): Promise<{ record: FirmwareRecord; absolutePath: string }> {
    const relativePath = this.decodeFirmwareId(firmwareId);
    const absolutePath = resolveRelativeWithinBase(this.baseDir, relativePath, { requireFile: true });

    const record = await this.describe(relativePath, absolutePath);
    if (!record) throw new HttpException(404, 'Firmware file not found');

    return { record, absolutePath };
  }

  public async listFirmware(filters: FirmwareFilters = {}): Promise<FirmwareRecord[]> {
    const records = await this.scan();

    const search = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
    const device = typeof filters.device === 'string' && filters.device.length > 0 ? filters.device : null;

    return records.filter(record => {
      if (device && record.device !== device) return false;
      if (filters.hardwareRevision && (record.hardwareRevision ?? '') !== filters.hardwareRevision) return false;
      if (search && !`${record.device}/${record.relativePath}`.toLowerCase().includes(search)) return false;
      return true;
    });
  }

  public async listDevices(): Promise<DeviceSummary[]> {
    const records = await this.scan();
    const byDevice = new Map<string, FirmwareRecord[]>();

    for (const record of records) {
      const bucket = byDevice.get(record.device);
      if (bucket) bucket.push(record);
      else byDevice.set(record.device, [record]);
    }

    return [...byDevice.entries()]
      .map(([device, entries]) => ({
        device,
        firmwareCount: entries.length,
        revisions: [...new Set(entries.map(entry => entry.hardwareRevision).filter((value): value is string => Boolean(value)))].sort(
          byVersionDescending,
        ),
        // `entries` is already sorted newest-first by `scan`.
        latest: entries[0] ?? null,
        totalBytes: entries.reduce((sum, entry) => sum + entry.size, 0),
      }))
      .sort((a, b) => a.device.localeCompare(b.device));
  }

  public async stats(): Promise<FirmwareStats> {
    const records = await this.scan();

    return {
      devices: new Set(records.map(record => record.device)).size,
      firmwareFiles: records.length,
      totalBytes: records.reduce((sum, record) => sum + record.size, 0),
    };
  }

  private async describe(relativePath: string, absolutePath: string): Promise<FirmwareRecord | null> {
    const segments = relativePath.split('/');
    if (segments.length < 2) return null;

    const filename = segments[segments.length - 1];
    if (!filename.toLowerCase().endsWith('.bin')) return null;

    try {
      const stats = await stat(absolutePath);
      if (!stats.isFile()) return null;

      return {
        id: this.encodeFirmwareId(relativePath),
        relativePath,
        device: segments[0],
        hardwareRevision: segments.length >= 3 ? segments[1] : null,
        filename,
        size: stats.size,
        modifiedAt: stats.mtime.toISOString(),
      };
    } catch (error) {
      logger.error(`Failed to stat firmware file ${relativePath}: ${error}`);
      return null;
    }
  }

  /**
   * Walks the firmware tree and returns every `.bin` file, newest first within each device.
   * Unreadable directories are logged and skipped rather than failing the whole listing.
   */
  private async scan(): Promise<FirmwareRecord[]> {
    if (!existsSync(this.baseDir)) return [];

    let deviceEntries: Dirent[];
    try {
      deviceEntries = await readdir(this.baseDir, { withFileTypes: true });
    } catch (error) {
      logger.error(`Failed to read firmware directory ${this.baseDir}: ${error}`);
      return [];
    }

    const records: FirmwareRecord[] = [];

    for (const deviceEntry of deviceEntries) {
      if (!deviceEntry.isDirectory()) continue;
      if (deviceEntry.name === LOG_DIRECTORY_NAME || deviceEntry.name.startsWith('.')) continue;

      const device = deviceEntry.name;
      const deviceDir = join(this.baseDir, device);

      let children: Dirent[];
      try {
        children = await readdir(deviceDir, { withFileTypes: true });
      } catch (error) {
        logger.error(`Failed to read device directory ${device}: ${error}`);
        continue;
      }

      for (const child of children) {
        if (child.name.startsWith('.')) continue;

        if (child.isFile()) {
          if (!child.name.toLowerCase().endsWith('.bin')) continue;
          const record = await this.describe(`${device}/${child.name}`, join(deviceDir, child.name));
          if (record) records.push(record);
          continue;
        }

        if (!child.isDirectory()) continue;

        const revision = child.name;
        const revisionDir = join(deviceDir, revision);

        let files: Dirent[];
        try {
          files = await readdir(revisionDir, { withFileTypes: true });
        } catch (error) {
          logger.error(`Failed to read revision directory ${device}/${revision}: ${error}`);
          continue;
        }

        for (const file of files) {
          if (!file.isFile() || file.name.startsWith('.')) continue;
          if (!file.name.toLowerCase().endsWith('.bin')) continue;

          const record = await this.describe(`${device}/${revision}/${file.name}`, join(revisionDir, file.name));
          if (record) records.push(record);
        }
      }
    }

    return records.sort((a, b) => {
      if (a.device !== b.device) return a.device.localeCompare(b.device);

      const revisionOrder = byVersionDescending(a.hardwareRevision, b.hardwareRevision);
      if (revisionOrder !== 0) return revisionOrder;

      return a.filename.localeCompare(b.filename);
    });
  }
}
