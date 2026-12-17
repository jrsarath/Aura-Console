import type { FirmwareChannel, FirmwareReleaseDto, FirmwareReleaseStatus } from '@aura/contracts';
import type { FirmwareReleaseRow } from './firmware-releases.schema';

export function mapFirmwareReleaseRowToDto(row: FirmwareReleaseRow): FirmwareReleaseDto {
  return {
    id: row.id,
    productId: row.productId,
    version: row.version,
    name: row.name,
    channel: row.channel as FirmwareChannel,
    status: row.status as FirmwareReleaseStatus,
    artifactId: row.artifactId,
    hardwareRevisionIds: row.hardwareRevisionIds,
    releaseNotes: row.releaseNotes,
    releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
    retiredAt: row.retiredAt ? row.retiredAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
