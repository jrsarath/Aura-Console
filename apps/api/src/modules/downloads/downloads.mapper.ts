import type { DownloadDto, DownloadStatus } from '@aura/contracts';
import type { DownloadRow } from './downloads.schema';

export function mapDownloadRowToDto(row: DownloadRow): DownloadDto {
  return {
    id: row.id,
    device: row.device,
    hardwareRevision: row.hardwareRevision,
    filename: row.filename,
    version: row.version,
    clientIp: row.clientIp,
    userAgent: row.userAgent,
    headers: row.headers,
    size: row.size,
    durationMs: row.durationMs,
    status: row.status as DownloadStatus,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  };
}
