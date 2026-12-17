import type {
  CredentialProfile,
  ManufacturingArtifactRefDto,
  ManufacturingCredentialStatus,
  ManufacturingCustodyType,
  ManufacturingVerificationStepDto,
  MatterManufacturingCredentialDto,
  VerificationLadderStatus,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import type { AuraTransaction } from '@/infrastructure/database/database.service';
import { AuditService } from '@/modules/audit/audit.service';
import { toManufacturingCredentialDto } from './manufacturing-credentials.mapper';
import {
  CREDENTIAL_PROFILE_CATALOGUE,
  deriveHardwareVerification,
  validateManufacturingEvidencePayload,
  type CredentialProfileMetadata,
} from './manufacturing-credentials.policy';
import { ManufacturingCredentialsRepository } from './manufacturing-credentials.repository';
import type {
  ManufacturingAttestationRecord,
  ManufacturingErrorRecord,
  ManufacturingIdentitySnapshotRecord,
  ManufacturingTargetRecord,
} from './manufacturing-credentials.schema';

export interface RecordManufacturingEvidenceInput {
  deviceId: string;
  provisioningJobId: string;
  provisioningAttemptId: string;
  provider: string;
  credentialProfile: CredentialProfile;
  status: ManufacturingCredentialStatus;
  toolVersion?: string | null;
  vendorId?: number | null;
  productId?: number | null;
  deviceType?: number | null;
  manufacturingPartitionLabel?: string | null;
  credentialReference?: string | null;
  commissioningDataReference?: string | null;
  artifactReference?: string | null;
  attestation?: ManufacturingAttestationRecord | null;
  custody?: ManufacturingCustodyType;
  verification: {
    status: VerificationLadderStatus;
    method: string;
    detail?: string;
    steps?: ManufacturingVerificationStepDto[];
  };
  toolchain?: Record<string, unknown> | null;
  target?: ManufacturingTargetRecord | null;
  artifacts?: ManufacturingArtifactRefDto[];
  preWriteIdentity?: ManufacturingIdentitySnapshotRecord | null;
  postWriteIdentity?: ManufacturingIdentitySnapshotRecord | null;
  error?: ManufacturingErrorRecord | null;
  agentId: string;
}

@Injectable()
export class ManufacturingCredentialsService {
  constructor(
    private readonly repository: ManufacturingCredentialsRepository,
    private readonly auditService: AuditService,
  ) {}

  listProfiles(): readonly CredentialProfileMetadata[] {
    return CREDENTIAL_PROFILE_CATALOGUE;
  }

  async getCurrentForDevice(deviceId: string): Promise<MatterManufacturingCredentialDto> {
    const row = await this.repository.findCurrentByDeviceId(deviceId);
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `No manufacturing credential evidence recorded for device ${deviceId}`,
      );
    }
    return toManufacturingCredentialDto(row);
  }

  async getHistoryForDevice(deviceId: string): Promise<MatterManufacturingCredentialDto[]> {
    const rows = await this.repository.listHistoryByDeviceId(deviceId);
    return rows.map(toManufacturingCredentialDto);
  }

  /**
   * Written exclusively by agent provisioning result/fail flows (never via admin UI).
   */
  async recordFromAgent(
    input: RecordManufacturingEvidenceInput,
    tx?: AuraTransaction,
  ): Promise<MatterManufacturingCredentialDto> {
    validateManufacturingEvidencePayload({
      credentialReference: input.credentialReference,
      commissioningDataReference: input.commissioningDataReference,
      artifactReference: input.artifactReference,
      attestation: input.attestation,
      artifacts: input.artifacts,
      toolchain: input.toolchain,
    });

    const now = new Date();
    const hasRealTarget =
      input.target !== null &&
      input.target !== undefined &&
      input.target.connectionType !== 'mock' &&
      input.target.connectionType !== 'none';

    const hardwareVerification = deriveHardwareVerification(
      input.provider,
      input.verification.status,
      hasRealTarget,
    );

    const row = await this.repository.recordForDevice(
      {
        id: generateUuidV7(),
        deviceId: input.deviceId,
        provisioningJobId: input.provisioningJobId,
        provisioningAttemptId: input.provisioningAttemptId,
        provider: input.provider,
        credentialProfile: input.credentialProfile,
        status: input.status,
        current: true,
        toolVersion: input.toolVersion ?? null,
        vendorId: input.vendorId ?? null,
        productId: input.productId ?? null,
        deviceType: input.deviceType ?? null,
        manufacturingPartitionLabel: input.manufacturingPartitionLabel ?? null,
        credentialReference: input.credentialReference ?? null,
        commissioningDataReference: input.commissioningDataReference ?? null,
        artifactReference: input.artifactReference ?? null,
        attestation: input.attestation ?? null,
        custody: input.custody ?? 'none',
        verification: {
          status: input.verification.status,
          method: input.verification.method,
          ...(input.verification.detail !== undefined ? { detail: input.verification.detail } : {}),
          checkedAt: now.toISOString(),
          steps: input.verification.steps ?? [],
        },
        hardwareVerification,
        toolchain: input.toolchain ?? null,
        target: input.target ?? null,
        artifacts: input.artifacts ?? [],
        preWriteIdentity: input.preWriteIdentity ?? null,
        postWriteIdentity: input.postWriteIdentity ?? null,
        error: input.error ?? null,
        recordedAt: now,
        supersededAt: null,
        createdAt: now,
        updatedAt: now,
      },
      tx,
    );

    await this.auditService.record(
      {
        actorType: 'agent',
        actorUserId: null,
        actorEmail: input.agentId,
        action:
          input.status === 'recorded'
            ? 'manufacturingCredential.record'
            : 'manufacturingCredential.fail',
        result: input.status === 'recorded' ? 'success' : 'failure',
        targetType: 'matter_manufacturing_credential',
        targetId: row.id,
        metadata: {
          deviceId: input.deviceId,
          provisioningJobId: input.provisioningJobId,
          provider: input.provider,
          credentialProfile: input.credentialProfile,
          hardwareVerification,
          verificationStatus: input.verification.status,
        },
      },
      { tx },
    );

    return toManufacturingCredentialDto(row);
  }
}
