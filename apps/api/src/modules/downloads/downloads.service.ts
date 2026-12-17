import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertSafePathSegment,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type DownloadDto,
  type DownloadStatsDto,
  type DownloadStatus,
  type FirmwareFileEntryDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Logger } from 'pino';
import { ApiException } from '@/common/errors/apiException';
import { clientIp } from '@/common/http/requestContext';
import { generateUuidV7 } from '@/common/utils/id';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { APP_LOGGER } from '@/infrastructure/logger/logger';
import {
  decodeFirmwareId,
  encodeFirmwareId,
  FirmwareFsService,
  type ResolvedFirmwareFile,
} from '@/infrastructure/storage/firmwareFs';
import { AuditService } from '@/modules/audit/audit.service';
import { SigningService } from '@/modules/signing/signing.service';
import type { UploadFirmwareDto } from './downloads.dto';
import { mapDownloadRowToDto } from './downloads.mapper';
import { DownloadsRepository } from './downloads.repository';

const ALLOWLISTED_HEADERS = [
  'accept',
  'accept-encoding',
  'content-type',
  'range',
  'if-none-match',
  'x-request-id',
] as const;

function pickDiagnosticHeaders(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of ALLOWLISTED_HEADERS) {
    const val = req.header(name);
    if (val) {
      out[name] = val.slice(0, 200);
    }
  }
  return out;
}

@Injectable()
export class DownloadsService {
  constructor(
    private readonly downloadsRepository: DownloadsRepository,
    private readonly firmwareFs: FirmwareFsService,
    private readonly signingService: SigningService,
    private readonly auditService: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(APP_LOGGER) private readonly logger: Logger,
  ) {}

  async listDownloads(params: {
    device?: string;
    status?: DownloadStatus;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<DownloadDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.downloadsRepository.list(
      { device: params.device, status: params.status, cursor: cursor ?? undefined },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapDownloadRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async getStats(days = 30): Promise<DownloadStatsDto> {
    const since = new Date(Date.now() - days * 86_400_000);
    const byDevice = await this.downloadsRepository.aggregateStats(since);
    let total = 0;
    let succeeded = 0;
    let failed = 0;
    for (const row of byDevice) {
      total += row.total;
      succeeded += row.succeeded;
      failed += row.failed;
    }
    return { days, total, succeeded, failed, byDevice };
  }

  async listFirmwareFiles(): Promise<{ items: FirmwareFileEntryDto[] }> {
    const binaries = this.firmwareFs.listAllBinaries();
    const entries = binaries.map((b) => ({ firmwareId: encodeFirmwareId(b.storageKey) }));
    const states = await this.signingService.computeShallowStates(entries);

    return {
      items: binaries.map((b) => {
        const firmwareId = encodeFirmwareId(b.storageKey);
        return {
          firmwareId,
          storageKey: b.storageKey,
          device: b.device,
          hardwareRevision: b.hardwareRevision,
          filename: b.filename,
          sizeBytes: b.sizeBytes,
          modifiedAt: b.modifiedAt.toISOString(),
          signing: states.get(firmwareId) ?? { state: 'unsigned', verified: false },
        };
      }),
    };
  }

  async listFirmwareDevices() {
    const { items } = await this.listFirmwareFiles();
    const stats = await this.getStats(30);
    const statsByDevice = new Map(stats.byDevice.map((s) => [s.device, s]));
    const namespaces = new Map<string, { device: string; fileCount: number; downloads30d: number }>();

    for (const item of items) {
      const existing = namespaces.get(item.device) ?? {
        device: item.device,
        fileCount: 0,
        downloads30d: statsByDevice.get(item.device)?.total ?? 0,
      };
      existing.fileCount += 1;
      namespaces.set(item.device, existing);
    }

    return { items: Array.from(namespaces.values()) };
  }

  resolveByFirmwareId(firmwareId: string): ResolvedFirmwareFile {
    const storageKey = decodeFirmwareId(firmwareId);
    if (!storageKey) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid firmwareId');
    }
    return this.firmwareFs.resolveStorageKey(storageKey);
  }

  /**
   * Streams a firmware binary over HTTP with Range support and best-effort download logging (Spec §2.2, §4.1).
   */
  streamFirmware(resolved: ResolvedFirmwareFile, req: Request, res: Response, recordLog: boolean): void {
    const startedAt = Date.now();
    const totalSize = resolved.sizeBytes;

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${resolved.filename}"`);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Device', resolved.device);
    if (resolved.hardwareRevision) {
      res.setHeader('X-Device-HW-Revision', resolved.hardwareRevision);
    }
    res.setHeader('X-Firmware-Name', resolved.filename);

    let start = 0;
    let end = totalSize - 1;
    let statusCode = 200;

    const rangeHeader = req.header('range');
    if (rangeHeader && totalSize > 0) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const parsedStart = Number.parseInt(match[1]!, 10);
        const parsedEnd = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;
        if (parsedStart <= parsedEnd && parsedEnd < totalSize) {
          start = parsedStart;
          end = parsedEnd;
          statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        }
      }
    }

    const contentLength = totalSize === 0 ? 0 : end - start + 1;
    res.setHeader('Content-Length', String(contentLength));
    res.status(statusCode);

    const stream = fs.createReadStream(resolved.absolutePath, totalSize > 0 ? { start, end } : undefined);

    const persistBestEffort = (status: DownloadStatus, errorMessage?: string) => {
      if (!recordLog) return;
      const durationMs = Date.now() - startedAt;
      const ip = clientIp(req);
      this.firmwareFs.appendOtaTextLog(
        resolved.device,
        `${new Date().toISOString()} ip=${ip} hw=${resolved.hardwareRevision ?? '-'} file=${resolved.filename} status=${status} bytes=${contentLength} ms=${durationMs}`,
      );
      void this.downloadsRepository
        .create({
          id: generateUuidV7(),
          device: resolved.device,
          hardwareRevision: resolved.hardwareRevision,
          filename: resolved.filename,
          version: null,
          clientIp: ip,
          userAgent: (req.header('user-agent') ?? '').slice(0, 512),
          headers: pickDiagnosticHeaders(req),
          size: contentLength,
          durationMs,
          status,
          errorMessage: errorMessage ?? null,
          createdAt: new Date(),
        })
        .catch((err) => {
          this.logger.warn({ err, storageKey: resolved.storageKey }, 'download.log_failed');
        });
    };

    let finished = false;
    stream.on('end', () => {
      if (!finished) {
        finished = true;
        persistBestEffort('success');
      }
    });
    stream.on('error', (err) => {
      if (!finished) {
        finished = true;
        persistBestEffort('failed', err.message);
      }
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.end();
      }
    });
    res.on('close', () => {
      if (!finished && !res.writableEnded) {
        finished = true;
        stream.destroy();
        persistBestEffort('failed', 'client_aborted');
      }
    });

    stream.pipe(res);
  }

  /**
   * ★22 Quarantined firmware upload into FIRMWARE_DIR/<deviceSlug>/<hardwareSlug>/<filename>.
   */
  async uploadFirmwareWithQuarantine(input: UploadFirmwareDto): Promise<{
    id: string;
    storageKey: string;
    sha256: string;
    sizeBytes: number;
  }> {
    assertSafePathSegment(input.deviceSlug);
    assertSafePathSegment(input.hardwareSlug);
    assertSafePathSegment(input.filename);
    if (!input.filename.toLowerCase().endsWith('.bin')) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Firmware file must end with .bin');
    }

    const bytes = Buffer.from(input.contentBase64, 'base64');
    const maxBytes = 16 * 1024 * 1024;
    if (bytes.length === 0 || bytes.length > maxBytes) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        `Firmware binary must be between 1 byte and ${maxBytes} bytes`,
      );
    }

    const rootDir = path.resolve(process.cwd(), this.config.firmwareDir);
    const quarantineDir = path.join(rootDir, '.quarantine');
    const targetDir = path.join(rootDir, input.deviceSlug, input.hardwareSlug);
    const targetPath = path.join(targetDir, input.filename);

    fs.mkdirSync(quarantineDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(targetDir, { recursive: true });

    const realRoot = fs.realpathSync(rootDir);
    const realTargetDir = fs.realpathSync(targetDir);
    if (!realTargetDir.startsWith(`${realRoot}${path.sep}`)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid firmware destination path');
    }
    if (fs.existsSync(targetPath)) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFLICT_DUPLICATE',
        `Firmware file "${input.deviceSlug}/${input.hardwareSlug}/${input.filename}" already exists`,
      );
    }

    const tmpPath = path.join(quarantineDir, `${generateUuidV7()}.tmp`);
    try {
      fs.writeFileSync(tmpPath, bytes, { mode: 0o600 });
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (input.expectedSha256 && input.expectedSha256.toLowerCase() !== sha256) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'ARTIFACT_DIGEST_MISMATCH',
          'Uploaded firmware SHA-256 does not match expectedSha256',
        );
      }

      fs.renameSync(tmpPath, targetPath);
      const storageKey = `${input.deviceSlug}/${input.hardwareSlug}/${input.filename}`;
      await this.auditService.record({
        action: 'firmware.upload',
        result: 'success',
        targetType: 'firmware_file',
        targetId: storageKey,
        metadata: { storageKey, sha256, sizeBytes: bytes.length },
      });

      return {
        id: encodeFirmwareId(storageKey),
        storageKey,
        sha256,
        sizeBytes: bytes.length,
      };
    } catch (err) {
      if (fs.existsSync(tmpPath)) {
        fs.rmSync(tmpPath, { force: true });
      }
      throw err;
    }
  }
}
