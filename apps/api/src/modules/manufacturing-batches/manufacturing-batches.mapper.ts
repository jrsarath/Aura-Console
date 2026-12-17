import type { BatchStatus, ManufacturingBatchDto } from '@aura/contracts';
import type { ManufacturingBatchRow } from './manufacturing-batches.schema';

export function mapManufacturingBatchRowToDto(
  row: ManufacturingBatchRow,
  deviceCount: number,
): ManufacturingBatchDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    notes: row.notes,
    productId: row.productId,
    hardwareRevisionId: row.hardwareRevisionId,
    manufacturingProfileId: row.manufacturingProfileId,
    firmwareReference: row.firmwareReference,
    status: row.status as BatchStatus,
    deviceCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
