import type { FirmwareArtifactDto, SigningStateDto } from '@aura/contracts';
import type { FirmwareArtifactRow } from './firmware-artifacts.schema';

export function mapFirmwareArtifactRowToDto(
  row: FirmwareArtifactRow,
  signing: SigningStateDto,
): FirmwareArtifactDto {
  return {
    id: row.id,
    filename: row.filename,
    storageKey: row.storageKey,
    sha256: row.sha256,
    sizeBytes: row.sizeBytes,
    deviceTarget: row.deviceTarget,
    hardwareTarget: row.hardwareTarget,
    build: row.build,
    source: 'import',
    signing,
    createdAt: row.createdAt.toISOString(),
  };
}
