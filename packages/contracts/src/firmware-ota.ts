import type { FirmwareChannel, FirmwareReleaseStatus } from './domains.js';
import { defineTransitions } from './state-machine.js';

export const DOWNLOAD_STATUSES = ['success', 'failed'] as const;
export type DownloadStatus = (typeof DOWNLOAD_STATUSES)[number];

export const SIGNING_STATES = ['unsigned', 'signed', 'stale', 'invalid'] as const;
export type SigningState = (typeof SIGNING_STATES)[number];

export const SIGNING_REASONS = [
  'signature_digest_mismatch',
  'artifact_bytes_changed',
  'signature_invalid',
  'artifact_file_missing',
  'signing_key_unavailable',
] as const;
export type SigningReason = (typeof SIGNING_REASONS)[number];

export const RELEASE_BLOCKING_REASONS = [
  'artifact_missing',
  'artifact_file_missing',
  'artifact_bytes_changed',
  'unsigned',
  'signature_stale',
  'signature_invalid',
  'incompatible_hardware',
] as const;
export type ReleaseBlockingReason = (typeof RELEASE_BLOCKING_REASONS)[number];

export const OTA_DEPLOYMENT_STATUSES = [
  'requested',
  'awaiting_confirmation',
  'succeeded',
  'failed',
  'cancelled',
] as const;
export type OtaDeploymentStatus = (typeof OTA_DEPLOYMENT_STATUSES)[number];

export const OTA_ATTEMPT_STATUSES = [
  'started',
  'delivered',
  'reported_success',
  'reported_failure',
  'failed',
] as const;
export type OtaAttemptStatus = (typeof OTA_ATTEMPT_STATUSES)[number];

export const OTA_DEVICE_REPORT_RESULTS = ['downloaded', 'success', 'failure'] as const;
export type OtaDeviceReportResult = (typeof OTA_DEVICE_REPORT_RESULTS)[number];

/** FirmwareRelease lifecycle transitions (Spec §2.5). */
export const FIRMWARE_RELEASE_TRANSITIONS = defineTransitions<FirmwareReleaseStatus>({
  draft: ['testing', 'retired'],
  testing: ['draft', 'released', 'retired'],
  released: ['retired'],
  retired: [],
});

/** OtaDeployment lifecycle transitions (Spec §2.6). */
export const OTA_DEPLOYMENT_TRANSITIONS = defineTransitions<OtaDeploymentStatus>({
  requested: ['awaiting_confirmation', 'succeeded', 'failed', 'cancelled'],
  awaiting_confirmation: ['succeeded', 'failed', 'cancelled'],
  failed: ['requested'],
  succeeded: [],
  cancelled: [],
});

/** OtaAttempt lifecycle transitions (Spec §2.6). */
export const OTA_ATTEMPT_TRANSITIONS = defineTransitions<OtaAttemptStatus>({
  started: ['delivered', 'reported_success', 'reported_failure', 'failed'],
  delivered: ['reported_success', 'reported_failure', 'failed'],
  reported_success: [],
  reported_failure: [],
  failed: [],
});

export interface DownloadDto {
  id: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  version: string | null;
  clientIp: string | null;
  userAgent: string | null;
  headers: Record<string, string> | null;
  size: number | null;
  durationMs: number | null;
  status: DownloadStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface DownloadStatsDto {
  days: number;
  total: number;
  succeeded: number;
  failed: number;
  byDevice: { device: string; total: number; succeeded: number; failed: number }[];
}

export interface SigningKeyInfoDto {
  algorithm: 'ecdsa-p256-sha256';
  available: boolean;
  keyFingerprint: string | null;
  publicKeyPem: string | null;
  reason?: string;
}

export interface SigningStateDto {
  state: SigningState;
  verified: boolean;
  reason?: SigningReason;
  keyFingerprint?: string | null;
  signedAt?: string | null;
  signedByEmail?: string | null;
}

export interface SignatureDto {
  id: string;
  firmwareId: string;
  relativePath: string;
  algorithm: 'ecdsa-p256-sha256';
  keyFingerprint: string;
  signatureB64: string;
  artifactSha256: string;
  size: number;
  signedByUserId: string | null;
  signedByEmail: string | null;
  createdAt: string;
}

export interface FirmwareFileEntryDto {
  firmwareId: string;
  storageKey: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
  signing: SigningStateDto;
}

export interface FirmwareArtifactBuildDto {
  espIdfVersion?: string;
  espMatterVersion?: string;
  gitRevision?: string;
  builtAt?: string;
}

export interface FirmwareArtifactDto {
  id: string;
  filename: string;
  storageKey: string;
  sha256: string;
  sizeBytes: number;
  deviceTarget: string;
  hardwareTarget: string | null;
  build: FirmwareArtifactBuildDto | null;
  source: 'import';
  signing: SigningStateDto;
  createdAt: string;
}

export interface FirmwareReleaseDto {
  id: string;
  productId: string;
  version: string;
  name: string;
  channel: FirmwareChannel;
  status: FirmwareReleaseStatus;
  artifactId: string;
  hardwareRevisionIds: string[];
  releaseNotes: string | null;
  releasedAt: string | null;
  retiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseReadinessDto {
  releaseId: string;
  ready: boolean;
  reasons: ReleaseBlockingReason[];
  signing: SigningStateDto | null;
}

export interface OtaDeploymentDto {
  id: string;
  deviceId: string;
  firmwareReleaseId: string;
  status: OtaDeploymentStatus;
  terminal: boolean;
  requestedAt: string;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  awaitingConfirmationAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  cancelledByEmail: string | null;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OtaAttemptDto {
  id: string;
  deploymentId: string;
  deviceId: string;
  firmwareReleaseId: string;
  attemptNumber: number;
  status: OtaAttemptStatus;
  terminal: boolean;
  startedAt: string;
  completedAt: string | null;
  httpDelivery: { downloadId: null; servedAt: string | null } | null;
  deviceReport: {
    result: OtaDeviceReportResult;
    runningVersion: string | null;
    errorCode: string | null;
    errorMessage: string | null;
    reportedAt: string;
  } | null;
  error: { code: string; message: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface OtaReportResponseDto {
  recorded: boolean;
  deploymentId?: string;
  attemptId?: string;
  status?: OtaDeploymentStatus;
}
