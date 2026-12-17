import type {
  AgentReportableErrorCode,
  CredentialProfile,
  HardwareVerificationLevel,
} from './domains.js';
import { defineTransitions } from './state-machine.js';

export const AGENT_CREDENTIAL_STATUSES = ['active', 'revoked'] as const;
export type AgentCredentialStatus = (typeof AGENT_CREDENTIAL_STATUSES)[number];

export const AGENT_CREDENTIAL_EFFECTIVE_STATUSES = ['active', 'revoked', 'expired'] as const;
export type AgentCredentialEffectiveStatus = (typeof AGENT_CREDENTIAL_EFFECTIVE_STATUSES)[number];

export const PROVISIONING_JOB_STATUSES = [
  'requested',
  'claimed',
  'running',
  'succeeded',
  'failed',
  'cancelled',
] as const;
export type ProvisioningJobStatus = (typeof PROVISIONING_JOB_STATUSES)[number];

export const PROVISIONING_ATTEMPT_STATUSES = ['started', 'succeeded', 'failed'] as const;
export type ProvisioningAttemptStatus = (typeof PROVISIONING_ATTEMPT_STATUSES)[number];

export const VERIFICATION_LADDER_STATUSES = [
  'not_verified',
  'identity_confirmed',
  'partition_read_back',
  'manufacturing_data_verified',
] as const;
export type VerificationLadderStatus = (typeof VERIFICATION_LADDER_STATUSES)[number];

export const MANUFACTURING_CREDENTIAL_STATUSES = ['recorded', 'failed'] as const;
export type ManufacturingCredentialStatus = (typeof MANUFACTURING_CREDENTIAL_STATUSES)[number];

export const MANUFACTURING_CUSTODY_TYPES = ['agent-local', 'none'] as const;
export type ManufacturingCustodyType = (typeof MANUFACTURING_CUSTODY_TYPES)[number];

/** ProvisioningJob lifecycle transitions (Spec §2.7). Note: `failed` is non-terminal (`terminal: false`). */
export const PROVISIONING_JOB_TRANSITIONS = defineTransitions<ProvisioningJobStatus>({
  requested: ['claimed', 'cancelled'],
  claimed: ['running', 'failed', 'cancelled'],
  running: ['succeeded', 'failed', 'cancelled'],
  failed: ['requested', 'cancelled'],
  succeeded: [],
  cancelled: [],
});

export interface AgentCredentialPolicyDto {
  defaultTtlDays: number;
  maxTtlDays: number;
  allowNoExpiry: boolean;
}

export interface AgentCredentialDto {
  id: string;
  agentId: string;
  name: string;
  status: AgentCredentialStatus;
  effectiveStatus: AgentCredentialEffectiveStatus;
  expiresAt: string | null;
  lastSeenAt: string | null;
  lastRotatedAt: string | null;
  revokedAt: string | null;
  revokedByEmail: string | null;
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentCredentialResponse {
  credential: AgentCredentialDto;
  token: string;
  capped?: boolean;
}

export interface ProvisioningSpecificationDto {
  jobId: string;
  deviceId: string;
  publicDeviceId: string;
  serialNumber: string | null;
  product: {
    code: string;
    name: string;
    matterVendorId: number | null;
  };
  hardwareRevision: {
    code: string;
    chip: string | null;
    flashSize: number | null;
    partitionScheme: string | null;
  };
  profile: {
    id: string;
    name: string;
    provisioningProvider: string | null;
    matter: Record<string, unknown> | null;
    tooling: Record<string, unknown> | null;
    commissioning: Record<string, unknown> | null;
    espMatter: {
      credentialProfile: CredentialProfile;
      manufacturingPartitionLabel?: string;
    } | null;
  };
  firmware: {
    releaseId: string;
    version: string;
    artifactSha256: string;
    storageKey: string;
  } | null;
  expectedIdentity: {
    macAddress: string | null;
    efuseId: string | null;
  };
}

export interface ProvisioningJobDto {
  id: string;
  deviceId: string;
  manufacturingProfileId: string;
  manufacturingBatchId: string | null;
  firmwareReleaseId: string | null;
  providerId: string | null;
  status: ProvisioningJobStatus;
  terminal: boolean;
  stale: boolean;
  requestedAt: string;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  claimedAt: string | null;
  claimedByAgentId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  cancelledByEmail: string | null;
  attemptCount: number;
  lastError: { code: string; message: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProvisioningAttemptDto {
  id: string;
  provisioningJobId: string;
  deviceId: string;
  attemptNumber: number;
  status: ProvisioningAttemptStatus;
  terminal: boolean;
  agentId: string;
  startedAt: string;
  completedAt: string | null;
  result: Record<string, unknown> | null;
  error: { code: string; message: string; diagnostics?: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingVerificationStepDto {
  step: string;
  ok: boolean;
  detail?: string;
}

export interface ManufacturingArtifactRefDto {
  type: string;
  reference: string;
  sizeBytes: number;
  sha256: string;
}

export interface MatterManufacturingCredentialDto {
  id: string;
  deviceId: string;
  provisioningJobId: string;
  provisioningAttemptId: string;
  provider: string;
  credentialProfile: CredentialProfile;
  status: ManufacturingCredentialStatus;
  current: boolean;
  toolVersion: string | null;
  vendorId: number | null;
  productId: number | null;
  deviceType: number | null;
  manufacturingPartitionLabel: string | null;
  credentialReference: string | null;
  commissioningDataReference: string | null;
  artifactReference: string | null;
  attestation: { kind: 'development' | 'none'; reference: string } | null;
  custody: ManufacturingCustodyType;
  verification: {
    status: VerificationLadderStatus;
    method: string;
    detail?: string;
    checkedAt: string;
    steps: ManufacturingVerificationStepDto[];
  };
  hardwareVerification: HardwareVerificationLevel;
  toolchain: Record<string, unknown> | null;
  target: {
    agentId: string;
    targetId: string;
    connectionType: string;
    connectionLabel: string;
  } | null;
  artifacts: ManufacturingArtifactRefDto[];
  preWriteIdentity: { macAddress: string | null; efuseId: string | null } | null;
  postWriteIdentity: { macAddress: string | null; efuseId: string | null } | null;
  error: { code: AgentReportableErrorCode | string; message: string } | null;
  recordedAt: string;
  supersededAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingCredentialSummaryDto {
  status: ManufacturingCredentialStatus;
  credentialProfile: CredentialProfile;
  hardwareVerification: HardwareVerificationLevel;
  verificationStatus: VerificationLadderStatus;
  recordedAt: string;
}
