import type {
  ManufacturingCredentialSummaryDto,
  MatterManufacturingCredentialDto,
} from '@aura/contracts';
import type { MatterManufacturingCredentialRow } from './manufacturing-credentials.schema';

export function toManufacturingCredentialDto(
  row: MatterManufacturingCredentialRow,
): MatterManufacturingCredentialDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    provisioningJobId: row.provisioningJobId,
    provisioningAttemptId: row.provisioningAttemptId,
    provider: row.provider,
    credentialProfile: row.credentialProfile,
    status: row.status,
    current: row.current,
    toolVersion: row.toolVersion,
    vendorId: row.vendorId,
    productId: row.productId,
    deviceType: row.deviceType,
    manufacturingPartitionLabel: row.manufacturingPartitionLabel,
    credentialReference: row.credentialReference,
    commissioningDataReference: row.commissioningDataReference,
    artifactReference: row.artifactReference,
    attestation: row.attestation ?? null,
    custody: row.custody,
    verification: row.verification,
    hardwareVerification: row.hardwareVerification,
    toolchain: row.toolchain ?? null,
    target: row.target ?? null,
    artifacts: row.artifacts ?? [],
    preWriteIdentity: row.preWriteIdentity ?? null,
    postWriteIdentity: row.postWriteIdentity ?? null,
    error: row.error ?? null,
    recordedAt: row.recordedAt.toISOString(),
    supersededAt: row.supersededAt ? row.supersededAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toManufacturingCredentialSummaryDto(
  row: MatterManufacturingCredentialRow,
): ManufacturingCredentialSummaryDto {
  return {
    status: row.status,
    credentialProfile: row.credentialProfile,
    hardwareVerification: row.hardwareVerification,
    verificationStatus: row.verification.status,
    recordedAt: row.recordedAt.toISOString(),
  };
}
