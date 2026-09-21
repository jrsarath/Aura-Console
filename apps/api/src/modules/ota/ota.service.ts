import { createReadStream, existsSync, mkdirSync, statSync } from 'fs';
import { appendFile } from 'fs/promises';
import { join } from 'path';
import { FIRMWARE_DIR } from '@config';
import { logger } from '@utils/logger';
import { assertSafePathSegment, isWithin, resolveBaseDir, resolveDirectoryWithinBase } from '@utils/safe-path';
import { FIRMWARE_LOG_DIRECTORY, FirmwareFile, scanDeviceDirectory, scanFirmwareDirectory } from '@utils/firmware-tree';
import { DiagnosticHeaders, sanitizeLogField } from '@utils/request.util';
import DownloadModel from '@modules/ota/download.model';

/**
 * Device-facing OTA firmware service.
 *
 * This is the only part of the API that is reachable without operator authentication, because ESP32
 * devices in the field cannot present a session cookie. Security therefore rests on containment and
 * observability rather than on identity:
 *
 * - `device`, `hardwareRevision` and the requested filename are validated as individual path
 *   components (`assertSafePathSegment`), so `%2F`-encoded separators, `..`, absolute paths, NUL bytes
 *   and control characters are rejected with a 400 before touching the filesystem;
 * - every directory is resolved through `resolveDirectoryWithinBase` and every artifact through
 *   `@utils/firmware-tree`, which verifies `realpath` stays inside the firmware root — a symlink
 *   pointing at `/etc` cannot be listed or streamed;
 * - client-visible errors are generic (`Invalid device name`, `Firmware file not found`) and never
 *   contain a filesystem path; paths appear only in server logs, where the exception filter records
 *   each rejection with the request id;
 * - downloads are recorded with a fixed set of diagnostic fields (see `pickDiagnosticHeaders`), never
 *   with the full header set.
 *
 * Device authentication (device identity, signed requests) belongs to the future OTA/device identity
 * work and is intentionally not implemented here.
 */
export interface FirmwareEntry {
  device: string; // e.g. 'climate'
  hardwareRevision?: string | null; // hardware revision string
  filename: string; // basename of a file
  path: string; // absolute path inside the firmware root
  size?: number;
}

interface DownloadLogRecord {
  device: string;
  hardwareRevision: string | null;
  filename: string | undefined;
  clientIp: string;
  userAgent: string | null;
  size: number | undefined;
  durationMs: number | undefined;
  status: 'success' | 'failed';
  errorMessage: string | null;
}

const toEntries = (files: FirmwareFile[]): FirmwareEntry[] =>
  files.map(file => ({
    device: file.device,
    hardwareRevision: file.hardwareRevision,
    filename: file.filename,
    path: file.absolutePath,
    size: file.size,
  }));

export default class OTAService {
  private readonly baseDir: string;
  private readonly logDir: string;

  constructor() {
    /**
     * Resolved through the shared helper rather than by counting `..` segments from this file.
     *
     * The previous implementation hard-coded `join(__dirname, '..', '..', FIRMWARE_DIR)`, which only
     * worked while this file sat at a fixed depth and silently pointed somewhere else as soon as the
     * module moved (and could not honour an absolute `FIRMWARE_DIR` at all, because `path.join`
     * concatenates rather than resetting). `resolveBaseDir` is the same helper the dashboard's inventory
     * uses, so the two views of the firmware tree cannot disagree about where it is.
     */
    this.baseDir = resolveBaseDir(FIRMWARE_DIR);
    this.logDir = join(this.baseDir, FIRMWARE_LOG_DIRECTORY);

    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true });
    }
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  /**
   * Firmware available for a device, newest hardware revision first.
   *
   * When a hardware revision is given and `firmwares/<device>/<revision>` exists, only that directory
   * is listed (every entry reporting that revision); otherwise the whole device directory is scanned,
   * which covers both the legacy flat layout and multi-revision devices. Ordering and the `*.bin` /
   * hidden-file rules live in `@utils/firmware-tree`, so this listing and the dashboard inventory
   * return the same artifacts in the same order.
   */
  public async listVersions(device: string, hardwareRevision?: string | null): Promise<FirmwareEntry[]> {
    const deviceName = assertSafePathSegment(device, 'Invalid device name');
    const deviceDir = resolveDirectoryWithinBase(this.baseDir, deviceName, 'Invalid device name');
    if (!deviceDir) return [];

    const revision = hardwareRevision ? assertSafePathSegment(hardwareRevision, 'Invalid hardware revision') : null;

    if (revision) {
      const revisionDir = join(deviceDir, revision);
      const stats = statSync(revisionDir, { throwIfNoEntry: false });

      if (stats?.isDirectory()) {
        return toEntries(await scanFirmwareDirectory(revisionDir, { baseDir: this.baseDir, device: deviceName, hardwareRevision: revision }));
      }

      // A path that exists but is not a directory used to yield an empty listing rather than falling
      // back to the whole device, so a request cannot silently receive a different revision's artifact.
      if (stats) return [];
    }

    return toEntries(await scanDeviceDirectory(deviceDir, this.baseDir, deviceName));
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

  /**
   * Records one firmware download in both logs.
   *
   * The two sinks have different purposes and must stay separate: the per-device text file is a
   * greppable operational tail that rotates, while the `Download` collection is the queryable record
   * used for per-device statistics and audit. Both are best-effort — a logging failure must never turn
   * a successful firmware download into an error for a device that is already rebooting into it.
   */
  public async logDownload(
    device: string,
    hardwareRevision: string | null,
    filename: string | undefined,
    clientIp: string,
    userAgent?: string | null,
    headers?: DiagnosticHeaders,
    size?: number,
    durationMs?: number,
    status: 'success' | 'failed' = 'success',
    errorMessage?: string | null,
  ): Promise<void> {
    const record: DownloadLogRecord = {
      device,
      hardwareRevision: hardwareRevision || null,
      filename,
      clientIp,
      userAgent: userAgent ?? null,
      size,
      durationMs,
      status,
      errorMessage: errorMessage || null,
    };

    await this.appendTextLog(record);

    try {
      await DownloadModel.create({
        device,
        hardwareRevision: record.hardwareRevision,
        filename: filename || 'unknown',
        version: null,
        clientIp: clientIp || null,
        userAgent: record.userAgent,
        headers: headers || {},
        size,
        durationMs,
        status,
        errorMessage: record.errorMessage,
      });
    } catch (error) {
      logger.error(`Failed to append firmware download log to DB: ${error}`);
    }
  }

  /**
   * Appends one line to `logs/<device>.log`.
   *
   * The file name is derived from a URL parameter, so it is re-validated here instead of trusting the
   * caller — this is the difference between a per-device log and an arbitrary-file append primitive
   * (`/aura/..%2F..%2F..%2Fetc%2Fpasswd/versions` used to reach `join(logDir, '../../etc/passwd.log')`).
   * A rejected value is logged without echoing it, since it is attacker-controlled.
   */
  private async appendTextLog(record: DownloadLogRecord): Promise<void> {
    let logfile: string;
    try {
      const deviceName = assertSafePathSegment(record.device, 'Invalid device name');
      logfile = join(this.logDir, `${deviceName}.log`);
      if (!isWithin(this.logDir, logfile)) {
        throw new Error('log path escaped the log directory');
      }
    } catch (error) {
      logger.warn(`Refusing to write OTA download log for unsafe device parameter (${sanitizeLogField(record.device, 64)}): ${error}`);
      return;
    }

    const line = [
      new Date().toISOString(),
      `device=${sanitizeLogField(record.device, 64)}`,
      `hw=${sanitizeLogField(record.hardwareRevision || 'unknown', 64)}`,
      `filename=${sanitizeLogField(record.filename || 'unknown', 64)}`,
      `ip=${sanitizeLogField(record.clientIp, 128)}`,
      `ua="${sanitizeLogField(record.userAgent, 512)}"`,
      `status=${record.status}`,
      `size=${record.size ?? ''}`,
      `durationMs=${record.durationMs ?? ''}`,
      `error="${sanitizeLogField(record.errorMessage, 256)}"`,
    ].join(' ');

    try {
      await appendFile(logfile, `${line}\n`, { encoding: 'utf8' });
    } catch (error) {
      logger.error(`Failed to append firmware download log to file: ${error}`);
    }
  }
}
