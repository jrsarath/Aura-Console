import type {
  CommissioningStatus,
  DeviceDto,
  DeviceStatus,
  ProvisioningStatus,
} from '@aura/contracts';
import type { DeviceRow } from './devices.schema';

export function mapDeviceRowToDto(row: DeviceRow): DeviceDto {
  return {
    id: row.id,
    publicDeviceId: row.publicDeviceId,
    serialNumber: row.serialNumber,
    productId: row.productId,
    hardwareRevisionId: row.hardwareRevisionId,
    manufacturingProfileId: row.manufacturingProfileId,
    manufacturingBatchId: row.manufacturingBatchId,
    status: row.status as DeviceStatus,
    provisioningStatus: row.provisioningStatus as ProvisioningStatus,
    commissioningStatus: row.commissioningStatus as CommissioningStatus,
    hardwareIdentity: {
      macAddress: row.macAddress,
      efuseId: row.efuseId,
    },
    currentFirmware: row.currentFirmware,
    currentFirmwareReleaseId: row.currentFirmwareReleaseId,
    manufacturingCredentialId: row.manufacturingCredentialId,
    matterIdentityId: row.matterIdentityId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
