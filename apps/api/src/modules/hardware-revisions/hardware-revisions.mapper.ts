import type { HardwareRevisionDto } from '@aura/contracts';
import type { HardwareRevisionRow } from './hardware-revisions.schema';

export function mapHardwareRevisionRowToDto(row: HardwareRevisionRow): HardwareRevisionDto {
  return {
    id: row.id,
    productId: row.productId,
    code: row.code,
    name: row.name,
    chip: row.chip,
    flashSize: row.flashSize,
    partitionScheme: row.partitionScheme,
    espIdfVersion: row.espIdfVersion,
    espMatterVersion: row.espMatterVersion,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
