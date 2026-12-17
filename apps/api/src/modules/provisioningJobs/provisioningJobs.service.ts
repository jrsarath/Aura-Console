import {
  AGENT_REPORTABLE_ERROR_CODES,
  assertSafeProvisioningSpecification,
  canTransition,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  PROVISIONING_JOB_TRANSITIONS,
  type AgentReportableErrorCode,
  type CredentialProfile,
  type ManufacturingArtifactRefDto,
  type ManufacturingCustodyType,
  type ManufacturingVerificationStepDto,
  type MatterManufacturingCredentialDto,
  type PaginatedResponse,
  type ProvisioningAttemptDto,
  type ProvisioningJobDto,
  type ProvisioningJobStatus,
  type ProvisioningSpecificationDto,
  type VerificationLadderStatus,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { getRequestContext } from '@/common/http/requestContext';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { FirmwareArtifactsRepository } from '@/modules/firmwareArtifacts/firmwareArtifacts.repository';
import { FirmwareReleasesRepository } from '@/modules/firmwareReleases/firmwareReleases.repository';
import { FirmwareReleasesService } from '@/modules/firmwareReleases/firmwareReleases.service';
import { HardwareRevisionsRepository } from '@/modules/hardwareRevisions/hardwareRevisions.repository';
import { ManufacturingCredentialsService } from '@/modules/manufacturingCredentials/manufacturingCredentials.service';
import type {
  ManufacturingAttestationRecord,
  ManufacturingIdentitySnapshotRecord,
  ManufacturingTargetRecord,
} from '@/modules/manufacturingCredentials/manufacturingCredentials.schema';
import { ManufacturingProfilesRepository } from '@/modules/manufacturingProfiles/manufacturingProfiles.repository';
import { MatterIdentitiesService } from '@/modules/matterIdentities/matterIdentities.service';
import { ProductsRepository } from '@/modules/products/products.repository';
import type { CreateProvisioningJobDto } from './provisioningJobs.dto';
import { toProvisioningAttemptDto, toProvisioningJobDto } from './provisioningJobs.mapper';
import { ProvisioningJobsRepository } from './provisioningJobs.repository';
import type { ProvisioningJobRow } from './provisioningJobs.schema';

const AGENT_ERROR_CODE_SET = new Set<string>(AGENT_REPORTABLE_ERROR_CODES);
const MAC_PATTERN = /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/;
const EFUSE_PATTERN = /^[0-9A-Fa-f]{4,64}$/;

export interface AgentResultPayload {
  provider: string;
  hardwareIdentity?: {
    macAddress?: string | null;
    efuseId?: string | null;
  };
  manufacturing?: {
    credentialProfile: CredentialProfile;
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
  };
  summary?: Record<string, unknown>;
}

export interface AgentFailurePayload {
  errorCode: string;
  message: string;
  diagnostics?: string;
  provider?: string;
  manufacturing?: {
    credentialProfile: CredentialProfile;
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
    verification?: {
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
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === '23505' || e.cause?.code === '23505';
}

function normalizeMac(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  const trimmed = value.trim().toUpperCase();
  if (!MAC_PATTERN.test(trimmed)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `Invalid MAC address format: "${value}"`,
    );
  }
  return trimmed;
}

function normalizeEfuse(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  const trimmed = value.trim().toUpperCase();
  if (!EFUSE_PATTERN.test(trimmed)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `Invalid eFuse ID format: "${value}"`,
    );
  }
  return trimmed;
}

@Injectable()
export class ProvisioningJobsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: ProvisioningJobsRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly manufacturingProfilesRepository: ManufacturingProfilesRepository,
    private readonly firmwareReleasesRepository: FirmwareReleasesRepository,
    private readonly firmwareReleasesService: FirmwareReleasesService,
    private readonly firmwareArtifactsRepository: FirmwareArtifactsRepository,
    private readonly manufacturingCredentialsService: ManufacturingCredentialsService,
    private readonly matterIdentitiesService: MatterIdentitiesService,
    private readonly auditService: AuditService,
  ) {}

  async list(params: {
    deviceId?: string;
    status?: ProvisioningJobStatus;
    providerId?: string;
    agentId?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<ProvisioningJobDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.repository.list(
      {
        deviceId: params.deviceId,
        status: params.status,
        providerId: params.providerId,
        agentId: params.agentId,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    const now = new Date();

    return {
      items: pageRows.map((row) => toProvisioningJobDto(row, now)),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async getById(id: string): Promise<ProvisioningJobDto> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${id} not found`);
    }
    return toProvisioningJobDto(row);
  }

  async listAttempts(jobId: string): Promise<ProvisioningAttemptDto[]> {
    const job = await this.repository.findById(jobId);
    if (!job) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
    }
    const rows = await this.repository.listAttemptsByJobId(jobId);
    return rows.map(toProvisioningAttemptDto);
  }

  /**
   * Resolves a live ProvisioningSpecificationDto from catalogue, device, profile, and optional release,
   * and enforces the forbidden specification key firewall (Spec §1.4, §2.7).
   */
  async resolveSpecification(job: ProvisioningJobRow): Promise<ProvisioningSpecificationDto> {
    const device = await this.devicesRepository.findById(job.deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${job.deviceId} not found`);
    }
    const product = await this.productsRepository.findById(device.productId);
    const revision = await this.hardwareRevisionsRepository.findById(device.hardwareRevisionId);
    const profile = await this.manufacturingProfilesRepository.findById(job.manufacturingProfileId);
    if (!product || !revision || !profile) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFIGURATION_INVALID',
        'Job references missing product, hardware revision, or manufacturing profile',
      );
    }

    let firmwareSpec: ProvisioningSpecificationDto['firmware'] = null;
    if (job.firmwareReleaseId) {
      const release = await this.firmwareReleasesRepository.findById(job.firmwareReleaseId);
      if (!release) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CONFIGURATION_INVALID',
          'Job references a missing firmware release',
        );
      }
      const artifact = await this.firmwareArtifactsRepository.findById(release.artifactId);
      if (!artifact) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CONFIGURATION_INVALID',
          'Job firmware release references a missing artifact',
        );
      }
      firmwareSpec = {
        releaseId: release.id,
        version: release.version,
        artifactSha256: artifact.sha256,
        storageKey: artifact.storageKey,
      };
    }

    const spec: ProvisioningSpecificationDto = {
      jobId: job.id,
      deviceId: device.id,
      publicDeviceId: device.publicDeviceId,
      serialNumber: device.serialNumber,
      product: {
        code: product.code,
        name: product.name,
        matterVendorId: product.matterVendorId,
      },
      hardwareRevision: {
        code: revision.code,
        chip: revision.chip,
        flashSize: revision.flashSize,
        partitionScheme: revision.partitionScheme,
      },
      profile: {
        id: profile.id,
        name: profile.name,
        provisioningProvider: job.providerId ?? profile.provisioningProvider,
        matter: (profile.matter as Record<string, unknown> | null) ?? null,
        tooling: (profile.tooling as Record<string, unknown> | null) ?? null,
        commissioning: (profile.commissioning as Record<string, unknown> | null) ?? null,
        espMatter: profile.espMatter
          ? {
              credentialProfile: profile.espMatter.credentialProfile ?? 'development',
              ...(profile.espMatter.manufacturingPartitionLabel
                ? { manufacturingPartitionLabel: profile.espMatter.manufacturingPartitionLabel }
                : {}),
            }
          : null,
      },
      firmware: firmwareSpec,
      expectedIdentity: {
        macAddress: device.macAddress,
        efuseId: device.efuseId,
      },
    };

    try {
      assertSafeProvisioningSpecification(spec);
    } catch (err) {
      await this.auditService.record({
        action: 'provisioningJob.specRejected',
        result: 'failure',
        targetType: 'provisioning_job',
        targetId: job.id,
        metadata: {
          deviceId: job.deviceId,
          reason: err instanceof Error ? err.message : 'Forbidden specification key',
        },
      });
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'CONFIGURATION_INVALID',
        err instanceof Error ? err.message : 'Provisioning specification contains a forbidden key',
      );
    }

    return spec;
  }

  private async validateJobPrerequisites(params: {
    deviceId: string;
    manufacturingProfileId?: string;
    firmwareReleaseId?: string | null;
  }) {
    const device = await this.devicesRepository.findById(params.deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${params.deviceId} not found`);
    }
    if (device.status !== 'provisioning_ready') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Device must be in provisioning_ready state to create or retry a provisioning job (current: ${device.status})`,
      );
    }

    const profileId = params.manufacturingProfileId ?? device.manufacturingProfileId;
    if (!profileId) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'CONFIGURATION_INVALID',
        'A manufacturingProfileId must be specified or assigned to the device',
      );
    }

    const profile = await this.manufacturingProfilesRepository.findById(profileId);
    if (!profile || !profile.active) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'CONFIGURATION_INVALID',
        'Manufacturing profile does not exist or is inactive',
      );
    }
    if (
      profile.productId !== device.productId ||
      profile.hardwareRevisionId !== device.hardwareRevisionId
    ) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'PARENT_MISMATCH',
        'Manufacturing profile does not match device product and hardware revision',
      );
    }

    if (params.firmwareReleaseId) {
      const release = await this.firmwareReleasesRepository.findById(params.firmwareReleaseId);
      if (!release) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Firmware release does not exist',
        );
      }
      if (release.status !== 'released') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'RELEASE_NOT_READY',
          `Firmware release must be in released state (current: ${release.status})`,
        );
      }
      if (
        release.productId !== device.productId ||
        !release.hardwareRevisionIds.includes(device.hardwareRevisionId)
      ) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Firmware release is not compatible with device product or hardware revision',
        );
      }
      const readiness = await this.firmwareReleasesService.evaluateReadiness(release);
      if (!readiness.ready) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'RELEASE_NOT_READY',
          `Firmware release failed deep readiness verification: ${readiness.reasons.join(', ')}`,
          { details: { reasons: readiness.reasons } },
        );
      }
    }

    return { device, profile };
  }

  async create(input: CreateProvisioningJobDto): Promise<ProvisioningJobDto> {
    const { device, profile } = await this.validateJobPrerequisites({
      deviceId: input.deviceId,
      manufacturingProfileId: input.manufacturingProfileId,
      firmwareReleaseId: input.firmwareReleaseId ?? null,
    });

    const ctx = getRequestContext();
    const now = new Date();
    const providerId = input.providerId ?? profile.provisioningProvider ?? null;

    const jobRow = {
      id: generateUuidV7(),
      deviceId: device.id,
      manufacturingProfileId: profile.id,
      manufacturingBatchId: device.manufacturingBatchId ?? null,
      firmwareReleaseId: input.firmwareReleaseId ?? null,
      providerId,
      status: 'requested' as const,
      terminal: false,
      requestedAt: now,
      requestedByUserId: ctx?.actor?.id ?? null,
      requestedByEmail: ctx?.actor?.email ?? null,
      claimedAt: null,
      claimedByAgentId: null,
      startedAt: null,
      completedAt: null,
      failedAt: null,
      cancelledAt: null,
      cancelledByEmail: null,
      attemptCount: 0,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    // Validate specification safety BEFORE persisting
    await this.resolveSpecification(jobRow);

    let created: ProvisioningJobRow;
    try {
      created = await this.database.tx(async (tx) => {
        const inserted = await this.repository.create(jobRow, tx);
        await this.devicesRepository.updateById(
          device.id,
          { provisioningStatus: 'pending', updatedAt: now },
          tx,
        );
        return inserted;
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CONFLICT',
          'Device already has an active (non-terminal) provisioning job',
        );
      }
      throw err;
    }

    await this.auditService.record({
      action: 'provisioningJob.create',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: created.id,
      metadata: {
        deviceId: device.id,
        manufacturingProfileId: profile.id,
        providerId,
        firmwareReleaseId: input.firmwareReleaseId ?? null,
      },
    });

    return toProvisioningJobDto(created);
  }

  async cancel(id: string): Promise<ProvisioningJobDto> {
    const ctx = getRequestContext();
    const updated = await this.database.tx(async (tx) => {
      const job = await this.repository.findByIdForUpdate(id, tx);
      if (!job) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${id} not found`);
      }
      if (!canTransition(PROVISIONING_JOB_TRANSITIONS, job.status, 'cancelled')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot cancel provisioning job in state ${job.status}`,
        );
      }

      const now = new Date();
      const activeAttempt = await this.repository.findActiveAttemptByJobId(job.id, tx);
      if (activeAttempt) {
        await this.repository.updateAttempt(
          activeAttempt.id,
          {
            status: 'failed',
            terminal: true,
            completedAt: now,
            error: {
              code: 'CANCELLED',
              message: 'Provisioning job was cancelled by an operator',
            },
            updatedAt: now,
          },
          tx,
        );
      }

      const cancelledJob = await this.repository.update(
        job.id,
        {
          status: 'cancelled',
          terminal: true,
          cancelledAt: now,
          cancelledByEmail: ctx?.actor?.email ?? null,
          updatedAt: now,
        },
        tx,
      );

      await this.devicesRepository.updateById(
        job.deviceId,
        { provisioningStatus: 'not_started', updatedAt: now },
        tx,
      );

      return cancelledJob!;
    });

    await this.auditService.record({
      action: 'provisioningJob.cancel',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: updated.id,
      metadata: { deviceId: updated.deviceId },
    });

    return toProvisioningJobDto(updated);
  }

  async retry(id: string): Promise<ProvisioningJobDto> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${id} not found`);
    }
    if (!canTransition(PROVISIONING_JOB_TRANSITIONS, existing.status, 'requested')) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Only failed provisioning jobs can be retried (current: ${existing.status})`,
      );
    }

    await this.validateJobPrerequisites({
      deviceId: existing.deviceId,
      manufacturingProfileId: existing.manufacturingProfileId,
      firmwareReleaseId: existing.firmwareReleaseId,
    });
    await this.resolveSpecification(existing);

    const updated = await this.database.tx(async (tx) => {
      const locked = await this.repository.findByIdForUpdate(id, tx);
      if (!locked || locked.status !== 'failed') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          'Provisioning job is no longer in failed state',
        );
      }
      const now = new Date();
      const next = await this.repository.update(
        locked.id,
        {
          status: 'requested',
          terminal: false,
          claimedAt: null,
          claimedByAgentId: null,
          startedAt: null,
          failedAt: null,
          lastError: null,
          updatedAt: now,
        },
        tx,
      );
      await this.devicesRepository.updateById(
        locked.deviceId,
        { provisioningStatus: 'pending', updatedAt: now },
        tx,
      );
      return next!;
    });

    await this.auditService.record({
      action: 'provisioningJob.retry',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: updated.id,
      metadata: { deviceId: updated.deviceId, attemptCount: updated.attemptCount },
    });

    return toProvisioningJobDto(updated);
  }

  // ---- Agent Execution Plane APIs (Surface 4) ----

  async claimNext(
    agentId: string,
    providerId?: string,
  ): Promise<{ job: ProvisioningJobDto; specification: ProvisioningSpecificationDto }> {
    const claimed = await this.database.tx((tx) =>
      this.repository.claimNextRequested(agentId, providerId, tx),
    );
    if (!claimed) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'NO_JOB_AVAILABLE',
        'No requested provisioning job available to claim',
      );
    }

    const specification = await this.resolveSpecification(claimed);

    await this.auditService.record({
      actorType: 'agent',
      actorUserId: null,
      actorEmail: agentId,
      action: 'provisioningJob.claim',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: claimed.id,
      metadata: { deviceId: claimed.deviceId, providerId: claimed.providerId },
    });

    return { job: toProvisioningJobDto(claimed), specification };
  }

  async claimById(
    jobId: string,
    agentId: string,
  ): Promise<{ job: ProvisioningJobDto; specification: ProvisioningSpecificationDto }> {
    const claimed = await this.database.tx(async (tx) => {
      const job = await this.repository.findByIdForUpdate(jobId, tx);
      if (!job) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
      }
      if (!canTransition(PROVISIONING_JOB_TRANSITIONS, job.status, 'claimed')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Provisioning job cannot be claimed from state ${job.status}`,
        );
      }
      const now = new Date();
      return (await this.repository.update(
        job.id,
        {
          status: 'claimed',
          claimedAt: now,
          claimedByAgentId: agentId,
          updatedAt: now,
        },
        tx,
      ))!;
    });

    const specification = await this.resolveSpecification(claimed);

    await this.auditService.record({
      actorType: 'agent',
      actorUserId: null,
      actorEmail: agentId,
      action: 'provisioningJob.claim',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: claimed.id,
      metadata: { deviceId: claimed.deviceId, explicitClaim: true },
    });

    return { job: toProvisioningJobDto(claimed), specification };
  }

  /** ★19 Read-only specification preview for `aura-manufacturing-agent --dry-run --job=<id>`. */
  async getPlan(
    jobId: string,
  ): Promise<{ job: ProvisioningJobDto; specification: ProvisioningSpecificationDto }> {
    const job = await this.repository.findById(jobId);
    if (!job) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
    }
    const specification = await this.resolveSpecification(job);
    return { job: toProvisioningJobDto(job), specification };
  }

  async start(
    jobId: string,
    agentId: string,
  ): Promise<{ job: ProvisioningJobDto; attempt: ProvisioningAttemptDto }> {
    const result = await this.database.tx(async (tx) => {
      const job = await this.repository.findByIdForUpdate(jobId, tx);
      if (!job) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
      }
      if (job.claimedByAgentId !== agentId) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Only the agent that claimed this provisioning job may start it',
        );
      }
      if (!canTransition(PROVISIONING_JOB_TRANSITIONS, job.status, 'running')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Provisioning job cannot transition to running from state ${job.status}`,
        );
      }

      const now = new Date();
      const attemptNumber = job.attemptCount + 1;
      const attempt = await this.repository.createAttempt(
        {
          id: generateUuidV7(),
          provisioningJobId: job.id,
          deviceId: job.deviceId,
          attemptNumber,
          status: 'started',
          terminal: false,
          agentId,
          startedAt: now,
          completedAt: null,
          result: null,
          error: null,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      const updatedJob = await this.repository.update(
        job.id,
        {
          status: 'running',
          startedAt: now,
          attemptCount: attemptNumber,
          updatedAt: now,
        },
        tx,
      );

      return { job: updatedJob!, attempt };
    });

    await this.auditService.record({
      actorType: 'agent',
      actorUserId: null,
      actorEmail: agentId,
      action: 'provisioningJob.start',
      result: 'success',
      targetType: 'provisioning_job',
      targetId: result.job.id,
      metadata: {
        deviceId: result.job.deviceId,
        attemptId: result.attempt.id,
        attemptNumber: result.attempt.attemptNumber,
      },
    });

    return {
      job: toProvisioningJobDto(result.job),
      attempt: toProvisioningAttemptDto(result.attempt),
    };
  }

  async reportResult(
    jobId: string,
    agentId: string,
    payload: AgentResultPayload,
  ): Promise<{
    job: ProvisioningJobDto;
    attempt: ProvisioningAttemptDto | null;
    credential: MatterManufacturingCredentialDto | null;
    recorded: boolean;
  }> {
    const reportedMac = normalizeMac(payload.hardwareIdentity?.macAddress);
    const reportedEfuse = normalizeEfuse(payload.hardwareIdentity?.efuseId);

    const outcome = await this.database.tx(async (tx) => {
      const job = await this.repository.findByIdForUpdate(jobId, tx);
      if (!job) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
      }

      // Idempotent duplicate result from the claiming agent
      if (job.status === 'succeeded' && job.claimedByAgentId === agentId) {
        const attempts = await this.repository.listAttemptsByJobId(job.id);
        const lastAttempt = attempts[attempts.length - 1] ?? null;
        return {
          job,
          attempt: lastAttempt,
          credential: null,
          recorded: false,
        };
      }

      if (job.claimedByAgentId !== agentId) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Only the claiming agent may report results for this job',
        );
      }
      if (!canTransition(PROVISIONING_JOB_TRANSITIONS, job.status, 'succeeded')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot report success for provisioning job in state ${job.status}`,
        );
      }

      const device = await this.devicesRepository.findById(job.deviceId);
      if (!device) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${job.deviceId} not found`);
      }

      // Strict identity protection: refuse overwriting existing MAC or eFuse with a different value
      if (device.macAddress && reportedMac && device.macAddress !== reportedMac) {
        await this.auditService.record({
          actorType: 'agent',
          actorUserId: null,
          actorEmail: agentId,
          action: 'provisioningJob.identityConflict',
          result: 'failure',
          targetType: 'device',
          targetId: device.id,
          metadata: {
            jobId: job.id,
            field: 'macAddress',
            expected: device.macAddress,
            reported: reportedMac,
          },
        });
        throw new ApiException(
          HttpStatus.CONFLICT,
          'IDENTITY_CONFLICT',
          'Reported MAC address conflicts with existing recorded device identity',
        );
      }
      if (device.efuseId && reportedEfuse && device.efuseId !== reportedEfuse) {
        await this.auditService.record({
          actorType: 'agent',
          actorUserId: null,
          actorEmail: agentId,
          action: 'provisioningJob.identityConflict',
          result: 'failure',
          targetType: 'device',
          targetId: device.id,
          metadata: {
            jobId: job.id,
            field: 'efuseId',
            expected: device.efuseId,
            reported: reportedEfuse,
          },
        });
        throw new ApiException(
          HttpStatus.CONFLICT,
          'IDENTITY_CONFLICT',
          'Reported eFuse ID conflicts with existing recorded device identity',
        );
      }

      const now = new Date();
      let attempt = await this.repository.findActiveAttemptByJobId(job.id, tx);
      if (!attempt) {
        attempt = await this.repository.createAttempt(
          {
            id: generateUuidV7(),
            provisioningJobId: job.id,
            deviceId: job.deviceId,
            attemptNumber: job.attemptCount + 1,
            status: 'succeeded',
            terminal: true,
            agentId,
            startedAt: now,
            completedAt: now,
            result: payload.summary ?? null,
            error: null,
            createdAt: now,
            updatedAt: now,
          },
          tx,
        );
      } else {
        attempt = (await this.repository.updateAttempt(
          attempt.id,
          {
            status: 'succeeded',
            terminal: true,
            completedAt: now,
            result: payload.summary ?? null,
            updatedAt: now,
          },
          tx,
        ))!;
      }

      let credentialDto: MatterManufacturingCredentialDto | null = null;
      if (payload.manufacturing) {
        credentialDto = await this.manufacturingCredentialsService.recordFromAgent(
          {
            deviceId: device.id,
            provisioningJobId: job.id,
            provisioningAttemptId: attempt.id,
            provider: payload.provider,
            credentialProfile: payload.manufacturing.credentialProfile,
            status: 'recorded',
            toolVersion: payload.manufacturing.toolVersion ?? null,
            vendorId: payload.manufacturing.vendorId ?? null,
            productId: payload.manufacturing.productId ?? null,
            deviceType: payload.manufacturing.deviceType ?? null,
            manufacturingPartitionLabel: payload.manufacturing.manufacturingPartitionLabel ?? null,
            credentialReference: payload.manufacturing.credentialReference ?? null,
            commissioningDataReference: payload.manufacturing.commissioningDataReference ?? null,
            artifactReference: payload.manufacturing.artifactReference ?? null,
            attestation: payload.manufacturing.attestation ?? null,
            custody: payload.manufacturing.custody ?? 'none',
            verification: payload.manufacturing.verification,
            toolchain: payload.manufacturing.toolchain ?? null,
            target: payload.manufacturing.target ?? null,
            artifacts: payload.manufacturing.artifacts ?? [],
            preWriteIdentity: payload.manufacturing.preWriteIdentity ?? null,
            postWriteIdentity: payload.manufacturing.postWriteIdentity ?? null,
            agentId,
          },
          tx,
        );
      }

      const updatedJob = (await this.repository.update(
        job.id,
        {
          status: 'succeeded',
          terminal: true,
          completedAt: now,
          lastError: null,
          updatedAt: now,
        },
        tx,
      ))!;

      try {
        await this.devicesRepository.updateById(
          device.id,
          {
            status: 'provisioned',
            provisioningStatus: 'completed',
            macAddress: device.macAddress ?? reportedMac,
            efuseId: device.efuseId ?? reportedEfuse,
            ...(credentialDto ? { manufacturingCredentialId: credentialDto.id } : {}),
            ...(job.firmwareReleaseId ? { currentFirmwareReleaseId: job.firmwareReleaseId } : {}),
            updatedAt: now,
          },
          tx,
        );

        // Auto-register MatterIdentity (registeredBy='provisioning', never issues) when hardware identity is present
        if (device.macAddress ?? reportedMac ?? device.efuseId ?? reportedEfuse) {
          await this.matterIdentitiesService.register(
            { deviceId: device.id },
            { registeredBy: 'provisioning', tx },
          );
        }
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'IDENTITY_CONFLICT',
            'Reported MAC address or eFuse ID is already assigned to another device',
          );
        }
        throw err;
      }

      await this.auditService.record(
        {
          actorType: 'agent',
          actorUserId: null,
          actorEmail: agentId,
          action: 'provisioningJob.succeed',
          result: 'success',
          targetType: 'provisioning_job',
          targetId: updatedJob.id,
          metadata: {
            deviceId: device.id,
            provider: payload.provider,
            attemptNumber: attempt.attemptNumber,
            hardwareVerification: credentialDto?.hardwareVerification ?? null,
          },
        },
        { tx },
      );

      return {
        job: updatedJob,
        attempt,
        credential: credentialDto,
        recorded: true,
      };
    });

    return {
      job: toProvisioningJobDto(outcome.job),
      attempt: outcome.attempt ? toProvisioningAttemptDto(outcome.attempt) : null,
      credential: outcome.credential,
      recorded: outcome.recorded,
    };
  }

  async reportFailure(
    jobId: string,
    agentId: string,
    payload: AgentFailurePayload,
  ): Promise<{ job: ProvisioningJobDto; attempt: ProvisioningAttemptDto | null }> {
    if (!AGENT_ERROR_CODE_SET.has(payload.errorCode)) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        `Unsupported agent errorCode "${payload.errorCode}"`,
      );
    }

    const errorCode = payload.errorCode as AgentReportableErrorCode;

    const outcome = await this.database.tx(async (tx) => {
      const job = await this.repository.findByIdForUpdate(jobId, tx);
      if (!job) {
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Provisioning job ${jobId} not found`);
      }
      if (job.claimedByAgentId !== agentId) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Only the claiming agent may report failure for this job',
        );
      }
      if (!canTransition(PROVISIONING_JOB_TRANSITIONS, job.status, 'failed')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot report failure for provisioning job in state ${job.status}`,
        );
      }

      const now = new Date();
      let attempt = await this.repository.findActiveAttemptByJobId(job.id, tx);
      if (attempt) {
        attempt = (await this.repository.updateAttempt(
          attempt.id,
          {
            status: 'failed',
            terminal: true,
            completedAt: now,
            error: {
              code: errorCode,
              message: payload.message,
              ...(payload.diagnostics ? { diagnostics: payload.diagnostics } : {}),
            },
            updatedAt: now,
          },
          tx,
        ))!;
      }

      if (payload.manufacturing && attempt) {
        await this.manufacturingCredentialsService.recordFromAgent(
          {
            deviceId: job.deviceId,
            provisioningJobId: job.id,
            provisioningAttemptId: attempt.id,
            provider: payload.provider ?? job.providerId ?? 'unknown',
            credentialProfile: payload.manufacturing.credentialProfile,
            status: 'failed',
            toolVersion: payload.manufacturing.toolVersion ?? null,
            vendorId: payload.manufacturing.vendorId ?? null,
            productId: payload.manufacturing.productId ?? null,
            deviceType: payload.manufacturing.deviceType ?? null,
            manufacturingPartitionLabel: payload.manufacturing.manufacturingPartitionLabel ?? null,
            credentialReference: payload.manufacturing.credentialReference ?? null,
            commissioningDataReference: payload.manufacturing.commissioningDataReference ?? null,
            artifactReference: payload.manufacturing.artifactReference ?? null,
            attestation: payload.manufacturing.attestation ?? null,
            custody: payload.manufacturing.custody ?? 'none',
            verification: payload.manufacturing.verification ?? {
              status: 'not_verified',
              method: 'failed_before_verification',
              detail: payload.message,
            },
            toolchain: payload.manufacturing.toolchain ?? null,
            target: payload.manufacturing.target ?? null,
            artifacts: payload.manufacturing.artifacts ?? [],
            preWriteIdentity: payload.manufacturing.preWriteIdentity ?? null,
            postWriteIdentity: payload.manufacturing.postWriteIdentity ?? null,
            error: { code: errorCode, message: payload.message },
            agentId,
          },
          tx,
        );
      }

      // IMPORTANT (Spec §2.7): `failed` keeps `terminal = false` so the operator can retry or cancel
      const updatedJob = (await this.repository.update(
        job.id,
        {
          status: 'failed',
          terminal: false,
          failedAt: now,
          lastError: { code: errorCode, message: payload.message },
          updatedAt: now,
        },
        tx,
      ))!;

      await this.devicesRepository.updateById(
        job.deviceId,
        { provisioningStatus: 'failed', updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          actorType: 'agent',
          actorUserId: null,
          actorEmail: agentId,
          action: 'provisioningJob.fail',
          result: 'failure',
          targetType: 'provisioning_job',
          targetId: updatedJob.id,
          metadata: {
            deviceId: job.deviceId,
            errorCode,
            message: payload.message,
          },
        },
        { tx },
      );

      return { job: updatedJob, attempt };
    });

    return {
      job: toProvisioningJobDto(outcome.job),
      attempt: outcome.attempt ? toProvisioningAttemptDto(outcome.attempt) : null,
    };
  }
}
