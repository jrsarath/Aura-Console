import type { ManufacturingProfileDto } from '@aura/contracts';
import type { ManufacturingProfileRow } from './manufacturing-profiles.schema';

export function mapManufacturingProfileRowToDto(row: ManufacturingProfileRow): ManufacturingProfileDto {
  return {
    id: row.id,
    productId: row.productId,
    hardwareRevisionId: row.hardwareRevisionId,
    name: row.name,
    description: row.description,
    provisioningProvider: row.provisioningProvider,
    firmwareReference: row.firmwareReference,
    matter: row.matter,
    tooling: row.tooling,
    commissioning: row.commissioning,
    espMatter: row.espMatter,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
