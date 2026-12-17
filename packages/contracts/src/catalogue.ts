import type {
  CommissioningStatus,
  CredentialProfile,
  DeviceStatus,
  ProvisioningStatus,
} from './domains.js';
import { defineTransitions } from './stateMachine.js';

export const PRODUCT_STATUSES = ['active', 'inactive'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const COMMISSIONING_MODES = ['random', 'fixed', 'derived'] as const;
export type CommissioningMode = (typeof COMMISSIONING_MODES)[number];

export const BATCH_STATUSES = ['draft', 'active', 'completed', 'cancelled'] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

/** ManufacturingBatch lifecycle transitions (Spec §2.4). */
export const BATCH_TRANSITIONS = defineTransitions<BatchStatus>({
  draft: ['active', 'cancelled'],
  active: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
});

/** Device status ladder (Spec §2.4). */
export const DEVICE_TRANSITIONS = defineTransitions<DeviceStatus>({
  registered: ['provisioning_ready', 'retired'],
  provisioning_ready: ['provisioned', 'registered', 'retired'],
  provisioned: ['verified', 'provisioning_ready', 'retired'],
  verified: ['ready', 'provisioned', 'retired'],
  ready: ['retired'],
  retired: [],
});

export interface FirmwareReferenceDto {
  device: string;
  hardwareRevision: string;
  filename: string;
}

export interface ProfileMatterConfigDto {
  vendorId?: number;
  productId?: number;
  deviceType?: number;
  credentialProvider?: string;
}

export interface ProfileToolingConfigDto {
  espIdfVersion?: string;
  espMatterVersion?: string;
}

export interface ProfileCommissioningConfigDto {
  discriminatorMode?: CommissioningMode;
  passcodeMode?: CommissioningMode;
}

export interface ProfileEspMatterConfigDto {
  credentialProfile: CredentialProfile;
  manufacturingPartitionLabel?: string;
}

export interface ProductDto {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  status: ProductStatus;
  matterVendorId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface HardwareRevisionDto {
  id: string;
  productId: string;
  code: string;
  name: string;
  chip: string | null;
  flashSize: number | null;
  partitionScheme: string | null;
  espIdfVersion: string | null;
  espMatterVersion: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingProfileDto {
  id: string;
  productId: string;
  hardwareRevisionId: string;
  name: string;
  description: string | null;
  provisioningProvider: string | null;
  firmwareReference: FirmwareReferenceDto | null;
  matter: ProfileMatterConfigDto | null;
  tooling: ProfileToolingConfigDto | null;
  commissioning: ProfileCommissioningConfigDto | null;
  espMatter: ProfileEspMatterConfigDto | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingBatchDto {
  id: string;
  code: string;
  name: string;
  notes: string | null;
  productId: string;
  hardwareRevisionId: string;
  manufacturingProfileId: string | null;
  firmwareReference: FirmwareReferenceDto | null;
  status: BatchStatus;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HardwareIdentityDto {
  macAddress: string | null;
  efuseId: string | null;
}

export interface DeviceDto {
  id: string;
  publicDeviceId: string;
  serialNumber: string | null;
  productId: string;
  hardwareRevisionId: string;
  manufacturingProfileId: string | null;
  manufacturingBatchId: string | null;
  status: DeviceStatus;
  provisioningStatus: ProvisioningStatus;
  commissioningStatus: CommissioningStatus;
  hardwareIdentity: HardwareIdentityDto;
  currentFirmware: FirmwareReferenceDto | null;
  currentFirmwareReleaseId: string | null;
  manufacturingCredentialId: string | null;
  matterIdentityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BulkImportDevicesResult {
  dryRun: boolean;
  batchId: string;
  count: number;
  devices: DeviceDto[];
}

export interface DeviceTimelineEntryDto {
  id: string;
  timestamp: string;
  source: 'audit' | 'provisioning' | 'ota' | 'commissioning' | 'diagnostics';
  action: string;
  result: string;
  actorEmail: string | null;
  metadata: Record<string, unknown> | null;
}
