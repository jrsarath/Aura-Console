import type { CredentialProfile, MatterIdentityStatus } from './domains.js';
import { defineTransitions } from './stateMachine.js';

// ---- M14 Matter Identities ----

export const MATTER_IDENTITY_TYPES = ['device_attestation'] as const;
export type MatterIdentityType = (typeof MATTER_IDENTITY_TYPES)[number];

export const MATTER_CREDENTIAL_KINDS = ['none', 'mock', 'development', 'production'] as const;
export type MatterCredentialKind = (typeof MATTER_CREDENTIAL_KINDS)[number];

export const MATTER_IDENTITY_VERIFICATION_STATUSES = [
  'not_verified',
  'self_consistent',
  'structural_only',
  'chain_verified',
  'failed',
] as const;
export type MatterIdentityVerificationStatus =
  (typeof MATTER_IDENTITY_VERIFICATION_STATUSES)[number];

export const MATTER_IDENTITY_REGISTERED_BY = ['operator', 'provisioning'] as const;
export type MatterIdentityRegisteredBy = (typeof MATTER_IDENTITY_REGISTERED_BY)[number];

export const MATTER_IDENTITY_TRANSITIONS = defineTransitions<MatterIdentityStatus>({
  registered: ['credential_issued', 'failed', 'superseded', 'revoked'],
  failed: ['credential_issued', 'superseded', 'revoked'],
  credential_issued: ['verified', 'superseded', 'revoked'],
  verified: ['superseded', 'revoked'],
  superseded: [],
  revoked: [],
});

export interface MatterProviderInfoDto {
  id: CredentialProfile;
  label: string;
  available: boolean;
  chainVerifiedCapable: boolean;
  description: string;
  honestStateNote: string;
}

export interface MatterIdentityDto {
  id: string;
  deviceId: string;
  status: MatterIdentityStatus;
  identityType: MatterIdentityType;
  current: boolean;
  supersedesId: string | null;
  provider: CredentialProfile | null;
  credentialProfile: CredentialProfile | null;
  credentialKind: MatterCredentialKind;
  credentialReference: string | null;
  credentialVersion: number;
  certificateSerial: string | null;
  verificationStatus: MatterIdentityVerificationStatus;
  registeredBy: MatterIdentityRegisteredBy;
  matter: {
    vendorId: number | null;
    productId: number | null;
    deviceType: number | null;
    serialNumber: string | null;
  };
  hardwareBinding: {
    macAddress: string | null;
    efuseId: string | null;
  };
  attestation: {
    issuerReference: string | null;
    chainVerified: boolean;
    detail?: string;
  } | null;
  verification: {
    status: MatterIdentityVerificationStatus;
    chainVerified: boolean;
    checkedAt: string;
    steps: Array<{ step: string; ok: boolean; detail?: string }>;
  } | null;
  lastError: { code: string; message: string } | null;
  issuedAt: string | null;
  verifiedAt: string | null;
  revokedAt: string | null;
  supersededAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---- M15 Matter Onboarding Assets ----

export const ONBOARDING_ASSET_KINDS = ['qr_code', 'manual_code'] as const;
export type OnboardingAssetKind = (typeof ONBOARDING_ASSET_KINDS)[number];

export const ONBOARDING_ASSET_STATUSES = [
  'blocked',
  'generated',
  'validated',
  'failed',
  'superseded',
  'revoked',
] as const;
export type OnboardingAssetStatus = (typeof ONBOARDING_ASSET_STATUSES)[number];

export interface MatterOnboardingAssetDto {
  id: string;
  deviceId: string;
  matterIdentityId: string | null;
  assetKind: OnboardingAssetKind;
  status: OnboardingAssetStatus;
  isTestFixture: boolean;
  payload: string | null;
  formattedManualCode: string | null;
  decodedMetadata: {
    version?: number;
    vendorId?: number;
    productId?: number;
    customFlow?: number;
    discoveryCapabilities?: number;
    discriminator?: number;
    shortDiscriminator?: number;
  } | null;
  blockReason: string | null;
  validation: {
    ok: boolean;
    checkedAt: string;
    detail?: string;
  } | null;
  generatedAt: string | null;
  validatedAt: string | null;
  revokedAt: string | null;
  supersededAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceOnboardingSummaryDto {
  deviceId: string;
  qrCode: MatterOnboardingAssetDto | null;
  manualCode: MatterOnboardingAssetDto | null;
  readyForLabelPrint: boolean;
  reasons: string[];
}

// ---- M16 Label Studio & Print Jobs ----

export const LABEL_TEMPLATE_STATUSES = ['draft', 'active', 'retired'] as const;
export type LabelTemplateStatus = (typeof LABEL_TEMPLATE_STATUSES)[number];

export interface LabelTemplateDto {
  id: string;
  templateId: string;
  version: number;
  name: string;
  description: string | null;
  status: LabelTemplateStatus;
  widthMm: number;
  heightMm: number;
  svgContent: string;
  variablesUsed: string[];
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LabelPrintJobDto {
  id: string;
  deviceId: string;
  templateRecordId: string;
  templateId: string;
  templateVersion: number;
  batchGroupId: string | null;
  isTestFixture: boolean;
  watermarkApplied: boolean;
  artifactSha256: string;
  artifactSizeBytes: number;
  requestedByEmail: string | null;
  createdAt: string;
}

// ---- M17 Matter Commissioning ----

export const COMMISSIONING_SESSION_STATUSES = [
  'requested',
  'in_progress',
  'succeeded',
  'failed',
  'outcome_unknown',
  'cancelled',
] as const;
export type CommissioningSessionStatus = (typeof COMMISSIONING_SESSION_STATUSES)[number];

export const COMMISSIONING_EVIDENCE_SOURCE_TYPES = [
  'operator_recorded',
  'controller_verified',
] as const;
export type CommissioningEvidenceSourceType =
  (typeof COMMISSIONING_EVIDENCE_SOURCE_TYPES)[number];

export const COMMISSIONING_SESSION_TRANSITIONS = defineTransitions<CommissioningSessionStatus>({
  requested: ['in_progress', 'cancelled'],
  in_progress: ['succeeded', 'failed', 'outcome_unknown', 'cancelled'],
  failed: ['requested', 'cancelled'],
  outcome_unknown: ['succeeded', 'failed'],
  succeeded: [],
  cancelled: [],
});

export interface MatterControllerInfoDto {
  id: string;
  label: string;
  available: boolean;
  sourceType: CommissioningEvidenceSourceType;
  description: string;
  honestStateNote: string;
}

export interface MatterFabricDto {
  id: string;
  controllerId: string;
  externalReference: string;
  label: string | null;
  firstObservedAt: string;
  lastObservedAt: string;
  deviceCount?: number;
}

export interface CommissioningEligibilityDto {
  deviceId: string;
  eligible: boolean;
  reasons: string[];
}

export interface CommissioningAttemptDto {
  id: string;
  sessionId: string;
  deviceId: string;
  attemptNumber: number;
  status: 'started' | 'succeeded' | 'failed' | 'outcome_unknown' | 'cancelled';
  sourceType: CommissioningEvidenceSourceType;
  startedAt: string;
  completedAt: string | null;
  recordedByEmail: string | null;
  notes: string | null;
  errorCode: string | null;
  createdAt: string;
}

export interface CommissioningSessionDto {
  id: string;
  deviceId: string;
  matterIdentityId: string;
  controllerId: string;
  status: CommissioningSessionStatus;
  terminal: boolean;
  sourceType: CommissioningEvidenceSourceType;
  fabricId: string | null;
  fabricReference: string | null;
  nodeReference: string | null;
  attemptCount: number;
  requestedByEmail: string | null;
  reconciledByEmail: string | null;
  reconciledAt: string | null;
  reconciliationNotes: string | null;
  lastError: { code: string; message: string } | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
