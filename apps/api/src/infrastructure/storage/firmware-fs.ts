import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assertSafePathSegment } from '@aura/contracts';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';

export interface ResolvedFirmwareFile {
  storageKey: string;
  absolutePath: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  sizeBytes: number;
  modifiedAt: Date;
}

const SEMVER_IN_NAME = /(\d+)\.(\d+)\.(\d+)/;

function compareBinFiles(a: { filename: string; mtimeMs: number }, b: { filename: string; mtimeMs: number }): number {
  const ma = a.filename.match(SEMVER_IN_NAME);
  const mb = b.filename.match(SEMVER_IN_NAME);
  if (ma && mb) {
    for (let i = 1; i <= 3; i += 1) {
      const diff = Number(mb[i]) - Number(ma[i]);
      if (diff !== 0) return diff;
    }
  }
  return b.mtimeMs - a.mtimeMs;
}

export function encodeFirmwareId(storageKey: string): string {
  return Buffer.from(storageKey, 'utf8').toString('base64url');
}

export function decodeFirmwareId(firmwareId: string): string | null {
  try {
    const decoded = Buffer.from(firmwareId, 'base64url').toString('utf8');
    if (!decoded || encodeFirmwareId(decoded) !== firmwareId) return null;
    return decoded;
  } catch {
    return null;
  }
}

@Injectable()
export class FirmwareFsService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  getRootDir(): string {
    const resolved = path.resolve(process.cwd(), this.config.firmwareDir);
    fs.mkdirSync(resolved, { recursive: true });
    return fs.realpathSync(resolved);
  }

  /**
   * Validates a 2-segment (<device>/<file>.bin) or 3-segment (<device>/<rev>/<file>.bin)
   * storage key and enforces realpath containment inside FIRMWARE_DIR (Spec §2.5, §3.5).
   */
  resolveStorageKey(storageKey: string): ResolvedFirmwareFile {
    const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const segments = normalized.split('/');
    if (segments.length !== 2 && segments.length !== 3) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Firmware storageKey must be 2 or 3 path segments (<device>/<file>.bin or <device>/<rev>/<file>.bin)',
      );
    }

    for (const seg of segments) {
      try {
        assertSafePathSegment(seg);
      } catch {
        throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', `Unsafe path segment: "${seg}"`);
      }
    }

    const filename = segments[segments.length - 1]!;
    if (!filename.toLowerCase().endsWith('.bin')) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Only .bin firmware files are allowed');
    }

    const rootDir = this.getRootDir();
    const candidate = path.resolve(rootDir, ...segments);

    if (!fs.existsSync(candidate)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware file not found');
    }

    const realTarget = fs.realpathSync(candidate);
    if (!realTarget.startsWith(`${rootDir}${path.sep}`)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Path escapes FIRMWARE_DIR');
    }

    const stat = fs.statSync(realTarget);
    if (!stat.isFile()) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware path is not a regular file');
    }

    return {
      storageKey: segments.join('/'),
      absolutePath: realTarget,
      device: segments[0]!,
      hardwareRevision: segments.length === 3 ? segments[1]! : null,
      filename,
      sizeBytes: stat.size,
      modifiedAt: stat.mtime,
    };
  }

  resolveSafeSegments(device: string, hardware: string, filename?: string): ResolvedFirmwareFile {
    if (filename) {
      return this.resolveStorageKey(`${device}/${hardware}/${filename}`);
    }
    const files = this.listHardwareBinaries(device, hardware);
    if (files.length === 0) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'No firmware binaries available for target');
    }
    files.sort((a, b) => compareBinFiles({ filename: a.filename, mtimeMs: a.modifiedAt.getTime() }, { filename: b.filename, mtimeMs: b.modifiedAt.getTime() }));
    return files[0]!;
  }

  listHardwareBinaries(device: string, hardware: string): ResolvedFirmwareFile[] {
    try {
      assertSafePathSegment(device);
      assertSafePathSegment(hardware);
    } catch {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Unsafe path segment');
    }

    const rootDir = this.getRootDir();
    const targetDir = path.resolve(rootDir, device, hardware);
    if (!fs.existsSync(targetDir)) return [];

    const realDir = fs.realpathSync(targetDir);
    if (!realDir.startsWith(`${rootDir}${path.sep}`)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Path escapes FIRMWARE_DIR');
    }

    const results: ResolvedFirmwareFile[] = [];
    for (const entry of fs.readdirSync(realDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.bin')) continue;
      try {
        results.push(this.resolveStorageKey(`${device}/${hardware}/${entry.name}`));
      } catch {
        // Ignore symlinks escaping root or invalid names
      }
    }
    return results;
  }

  listVersions(device: string): { device: string; revisions: { hardwareRevision: string; files: string[] }[]; rootFiles: string[] } {
    try {
      assertSafePathSegment(device);
    } catch {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Unsafe device namespace');
    }

    const rootDir = this.getRootDir();
    const deviceDir = path.resolve(rootDir, device);
    if (!fs.existsSync(deviceDir)) {
      return { device, revisions: [], rootFiles: [] };
    }

    const realDeviceDir = fs.realpathSync(deviceDir);
    if (!realDeviceDir.startsWith(`${rootDir}${path.sep}`)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Path escapes FIRMWARE_DIR');
    }

    const revisions: { hardwareRevision: string; files: string[] }[] = [];
    const rootFiles: string[] = [];

    for (const entry of fs.readdirSync(realDeviceDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'logs') continue;
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.bin')) {
        rootFiles.push(entry.name);
      } else if (entry.isDirectory()) {
        const bins = this.listHardwareBinaries(device, entry.name).map((f) => f.filename);
        if (bins.length > 0) {
          revisions.push({ hardwareRevision: entry.name, files: bins.sort() });
        }
      }
    }

    return { device, revisions, rootFiles: rootFiles.sort() };
  }

  listAllBinaries(): ResolvedFirmwareFile[] {
    const rootDir = this.getRootDir();
    const results: ResolvedFirmwareFile[] = [];

    for (const deviceEntry of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (!deviceEntry.isDirectory() || deviceEntry.name.startsWith('.') || deviceEntry.name === 'logs') {
        continue;
      }
      const versions = this.listVersions(deviceEntry.name);
      for (const file of versions.rootFiles) {
        try {
          results.push(this.resolveStorageKey(`${deviceEntry.name}/${file}`));
        } catch {
          // Skip invalid entries
        }
      }
      for (const rev of versions.revisions) {
        for (const file of rev.files) {
          try {
            results.push(this.resolveStorageKey(`${deviceEntry.name}/${rev.hardwareRevision}/${file}`));
          } catch {
            // Skip invalid entries
          }
        }
      }
    }

    return results;
  }

  async hashFileSha256(absolutePath: string): Promise<{ sha256: string; sizeBytes: number }> {
    return new Promise((resolve, reject) => {
      const hash = createHash('sha256');
      let sizeBytes = 0;
      const stream = fs.createReadStream(absolutePath);
      stream.on('data', (chunk) => {
        hash.update(chunk);
        sizeBytes += chunk.length;
      });
      stream.on('error', reject);
      stream.on('end', () => resolve({ sha256: hash.digest('hex'), sizeBytes }));
    });
  }

  appendOtaTextLog(device: string, line: string): void {
    try {
      assertSafePathSegment(device);
      const logsDir = path.join(this.getRootDir(), 'logs');
      fs.mkdirSync(logsDir, { recursive: true });
      fs.appendFileSync(path.join(logsDir, `${device}.log`), `${line}\n`, 'utf8');
    } catch {
      // Best-effort text logging (Spec §2.2, §3.7)
    }
  }
}
