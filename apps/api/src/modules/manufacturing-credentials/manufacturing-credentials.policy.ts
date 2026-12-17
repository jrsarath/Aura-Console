import {
  isSafeManufacturingReference,
  type CredentialProfile,
  type HardwareVerificationLevel,
  type ManufacturingArtifactRefDto,
  type VerificationLadderStatus,
} from '@aura/contracts';
import { HttpStatus } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';

const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

export interface CredentialProfileMetadata {
  profile: CredentialProfile;
  label: string;
  available: boolean;
  description: string;
  honestStateNote: string;
}

export const CREDENTIAL_PROFILE_CATALOGUE: readonly CredentialProfileMetadata[] = [
  {
    profile: 'mock',
    label: 'Mock (Simulated Bench)',
    available: true,
    description: 'Simulated provisioning for software and CI verification without attached hardware.',
    honestStateNote: 'Always recorded as mock_only — never elevated to hardware_tested or manufacturing_verified.',
  },
  {
    profile: 'development',
    label: 'Development (Test Attestation)',
    available: true,
    description: 'Local bench ESP-Matter manufacturing data with development/test attestation credentials.',
    honestStateNote: 'Hardware-verified with real bench read-back, but uses development attestation only.',
  },
  {
    profile: 'production',
    label: 'Production (PKI / HSM Attestation)',
    available: false,
    description: 'Production Matter DAC/PAI attestation provisioned from a production PKI/HSM.',
    honestStateNote:
      'Refused eagerly by the manufacturing agent until production attestation PKI integration is configured; never falls back to development or mock.',
  },
] as const;

/**
 * Pure server-side derivation of the honest-state hardwareVerification level (Spec §6.5).
 * The API never trusts a client-claimed hardwareVerification level.
 */
export function deriveHardwareVerification(
  provider: string,
  verificationStatus: VerificationLadderStatus,
  hasRealTarget: boolean,
): HardwareVerificationLevel {
  if (provider === 'mock' || !hasRealTarget) {
    return 'mock_only';
  }
  if (verificationStatus === 'manufacturing_data_verified') {
    return 'manufacturing_verified';
  }
  if (
    verificationStatus === 'partition_read_back' ||
    verificationStatus === 'identity_confirmed'
  ) {
    return 'hardware_tested';
  }
  return 'software_tested';
}

function assertOptionalSafeRef(field: string, value: string | null | undefined): void {
  if (value === null || value === undefined) return;
  if (!isSafeManufacturingReference(value)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `Field "${field}" must be a safe opaque single-segment manufacturing reference`,
    );
  }
}

function assertBasenameOnlyToolchain(toolchain: Record<string, unknown> | null | undefined): void {
  if (!toolchain) return;
  for (const [key, val] of Object.entries(toolchain)) {
    if (typeof val === 'string' && (val.includes('/') || val.includes('\\'))) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        `Toolchain field "${key}" must not contain filesystem path separators`,
      );
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      assertBasenameOnlyToolchain(val as Record<string, unknown>);
    }
  }
}

export function validateManufacturingEvidencePayload(input: {
  credentialReference?: string | null;
  commissioningDataReference?: string | null;
  artifactReference?: string | null;
  attestation?: { kind: 'development' | 'none'; reference: string } | null;
  artifacts?: ManufacturingArtifactRefDto[];
  toolchain?: Record<string, unknown> | null;
}): void {
  assertOptionalSafeRef('credentialReference', input.credentialReference);
  assertOptionalSafeRef('commissioningDataReference', input.commissioningDataReference);
  assertOptionalSafeRef('artifactReference', input.artifactReference);
  if (input.attestation) {
    assertOptionalSafeRef('attestation.reference', input.attestation.reference);
  }
  if (input.artifacts) {
    for (let i = 0; i < input.artifacts.length; i += 1) {
      const artifact = input.artifacts[i]!;
      assertOptionalSafeRef(`artifacts[${i}].reference`, artifact.reference);
      if (!SHA256_HEX_PATTERN.test(artifact.sha256)) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_FAILED',
          `artifacts[${i}].sha256 must be a 64-character lowercase hex SHA-256 digest`,
        );
      }
      if (!Number.isInteger(artifact.sizeBytes) || artifact.sizeBytes < 0) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_FAILED',
          `artifacts[${i}].sizeBytes must be a non-negative integer`,
        );
      }
    }
  }
  assertBasenameOnlyToolchain(input.toolchain);
}
