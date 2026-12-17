import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type OtaAttemptDto,
  type OtaDeploymentDto,
  type OtaDeploymentStatus,
  type OtaDeviceReportResult,
  type OtaReportResponseDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { DevicesService } from '@/modules/devices/devices.service';
import { FirmwareReleasesRepository } from '@/modules/firmware-releases/firmware-releases.repository';
import { FirmwareReleasesService } from '@/modules/firmware-releases/firmware-releases.service';
import { mapOtaAttemptRowToDto, mapOtaDeploymentRowToDto } from './ota-deployments.mapper';
import { OtaDeploymentsRepository } from './ota-deployments.repository';

@Injectable()
export class OtaDeploymentsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly otaDeploymentsRepository: OtaDeploymentsRepository,
    private readonly devicesService: DevicesService,
    private readonly devicesRepository: DevicesRepository,
    private readonly firmwareReleasesRepository: FirmwareReleasesRepository,
    private readonly firmwareReleasesService: FirmwareReleasesService,
    private readonly auditService: AuditService,
  ) {}

  private async verifyDeliveryGate(deviceId: string, firmwareReleaseId: string): Promise<void> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Device not found');
    }
    if (device.status === 'retired') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DELIVERY_GATE_FAILED',
        'Cannot deploy firmware to a retired device',
      );
    }

    const release = await this.firmwareReleasesRepository.findById(firmwareReleaseId);
    if (!release) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Firmware release not found');
    }
    if (release.status !== 'released') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DELIVERY_GATE_FAILED',
        `Firmware release must be in "released" status (currently "${release.status}")`,
      );
    }
    if (release.productId !== device.productId || !release.hardwareRevisionIds.includes(device.hardwareRevisionId)) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DELIVERY_GATE_FAILED',
        'Firmware release is not compatible with device product or hardware revision',
      );
    }

    const readiness = await this.firmwareReleasesService.evaluateReadiness(release);
    if (!readiness.ready) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DELIVERY_GATE_FAILED',
        `Firmware release failed deep readiness gate: ${readiness.reasons.join(', ')}`,
        { details: { reasons: readiness.reasons } },
      );
    }
  }

  async list(params: {
    deviceId?: string;
    firmwareReleaseId?: string;
    status?: OtaDeploymentStatus;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<OtaDeploymentDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.otaDeploymentsRepository.listDeployments(
      {
        deviceId: params.deviceId,
        firmwareReleaseId: params.firmwareReleaseId,
        status: params.status,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapOtaDeploymentRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async findById(id: string): Promise<OtaDeploymentDto | null> {
    const row = await this.otaDeploymentsRepository.findDeploymentById(id);
    return row ? mapOtaDeploymentRowToDto(row) : null;
  }

  async listAttempts(deploymentId: string): Promise<{ items: OtaAttemptDto[] }> {
    const dep = await this.otaDeploymentsRepository.findDeploymentById(deploymentId);
    if (!dep) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    const rows = await this.otaDeploymentsRepository.listAttemptsForDeployment(deploymentId);
    return { items: rows.map(mapOtaAttemptRowToDto) };
  }

  async findAttemptById(id: string): Promise<OtaAttemptDto | null> {
    const row = await this.otaDeploymentsRepository.findAttemptById(id);
    return row ? mapOtaAttemptRowToDto(row) : null;
  }

  async create(
    input: { deviceRef: string; firmwareReleaseId: string },
    actor: { userId: string; email: string },
  ): Promise<OtaDeploymentDto> {
    const device = await this.devicesService.findRowByRef(input.deviceRef);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Device not found');
    }

    await this.verifyDeliveryGate(device.id, input.firmwareReleaseId);

    const created = await this.database.tx(async (tx) => {
      const now = new Date();
      const deploymentId = generateUuidV7();
      const dep = await this.otaDeploymentsRepository.createDeployment(
        {
          id: deploymentId,
          deviceId: device.id,
          firmwareReleaseId: input.firmwareReleaseId,
          status: 'requested',
          terminal: false,
          requestedAt: now,
          requestedByUserId: actor.userId,
          requestedByEmail: actor.email,
          attemptCount: 1,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      await this.otaDeploymentsRepository.createAttempt(
        {
          id: generateUuidV7(),
          deploymentId,
          deviceId: device.id,
          firmwareReleaseId: input.firmwareReleaseId,
          attemptNumber: 1,
          status: 'started',
          terminal: false,
          startedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      return dep;
    });

    const dto = mapOtaDeploymentRowToDto(created);
    await this.auditService.record({
      action: 'otaDeployment.create',
      result: 'success',
      targetType: 'ota_deployment',
      targetId: dto.id,
      metadata: { deviceId: dto.deviceId, firmwareReleaseId: dto.firmwareReleaseId },
    });
    return dto;
  }

  async cancel(id: string, actorEmail: string): Promise<OtaDeploymentDto> {
    const existing = await this.otaDeploymentsRepository.findDeploymentById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    if (existing.status === 'succeeded' || existing.status === 'cancelled') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Cannot cancel deployment in terminal status "${existing.status}"`,
      );
    }

    const updated = await this.database.tx(async (tx) => {
      const now = new Date();
      const liveAttempt = await this.otaDeploymentsRepository.findLiveAttemptByDeploymentId(existing.id, tx);
      if (liveAttempt) {
        await this.otaDeploymentsRepository.updateAttempt(
          liveAttempt.id,
          {
            status: 'failed',
            terminal: true,
            completedAt: now,
            error: { code: 'CANCELLED', message: 'Cancelled by operator' },
            updatedAt: now,
          },
          tx,
        );
      }

      return this.otaDeploymentsRepository.updateDeployment(
        existing.id,
        {
          status: 'cancelled',
          terminal: true,
          cancelledAt: now,
          cancelledByEmail: actorEmail,
          updatedAt: now,
        },
        tx,
      );
    });

    const dto = mapOtaDeploymentRowToDto(updated);
    await this.auditService.record({
      action: 'otaDeployment.cancel',
      result: 'success',
      targetType: 'ota_deployment',
      targetId: dto.id,
      metadata: { deviceId: dto.deviceId },
    });
    return dto;
  }

  async retry(id: string): Promise<OtaDeploymentDto> {
    const existing = await this.otaDeploymentsRepository.findDeploymentById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OTA deployment not found');
    }
    if (existing.status !== 'failed') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Only failed deployments can be retried (currently "${existing.status}")`,
      );
    }

    // Re-prove deep delivery gate before retrying (Spec §2.6)
    await this.verifyDeliveryGate(existing.deviceId, existing.firmwareReleaseId);

    const updated = await this.database.tx(async (tx) => {
      const now = new Date();
      const dep = await this.otaDeploymentsRepository.incrementAttemptCountAndReset(existing.id, now, tx);
      await this.otaDeploymentsRepository.createAttempt(
        {
          id: generateUuidV7(),
          deploymentId: dep.id,
          deviceId: dep.deviceId,
          firmwareReleaseId: dep.firmwareReleaseId,
          attemptNumber: dep.attemptCount,
          status: 'started',
          terminal: false,
          startedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );
      return dep;
    });

    const dto = mapOtaDeploymentRowToDto(updated);
    await this.auditService.record({
      action: 'otaDeployment.retry',
      result: 'success',
      targetType: 'ota_deployment',
      targetId: dto.id,
      metadata: { attemptCount: dto.attemptCount },
    });
    return dto;
  }

  /**
   * Unauthenticated device OTA outcome report (`POST /aura/ota-result`, Spec §2.6, §4.1).
   * Updates Device.currentFirmwareReleaseId ONLY on verified `success` + matching `runningVersion`.
   */
  async recordDeviceReport(input: {
    publicDeviceId: string;
    deploymentId?: string;
    result: OtaDeviceReportResult;
    runningVersion?: string;
    errorCode?: string;
    errorMessage?: string;
  }): Promise<OtaReportResponseDto> {
    const device = await this.devicesRepository.findByPublicDeviceId(input.publicDeviceId.trim());
    if (!device) {
      await this.auditService.record({
        action: 'otaDeployment.reportRejected',
        result: 'failure',
        actorType: 'device',
        metadata: { publicDeviceId: input.publicDeviceId, reason: 'unknown_device' },
      });
      return { recorded: false };
    }

    const deployment = await this.otaDeploymentsRepository.findLiveDeploymentByDeviceId(device.id);
    if (!deployment || (input.deploymentId && deployment.id !== input.deploymentId)) {
      return { recorded: false };
    }

    const release = await this.firmwareReleasesRepository.findById(deployment.firmwareReleaseId);
    const liveAttempt = await this.otaDeploymentsRepository.findLiveAttemptByDeploymentId(deployment.id);
    if (!liveAttempt || !release) {
      return { recorded: false };
    }

    const now = new Date();
    const reportPayload = {
      result: input.result,
      runningVersion: input.runningVersion ?? null,
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage ?? null,
      reportedAt: now.toISOString(),
    };

    if (input.result === 'downloaded') {
      await this.database.tx(async (tx) => {
        await this.otaDeploymentsRepository.updateAttempt(
          liveAttempt.id,
          {
            status: 'delivered',
            httpDelivery: { downloadId: null, servedAt: now.toISOString() },
            deviceReport: reportPayload,
            updatedAt: now,
          },
          tx,
        );
        await this.otaDeploymentsRepository.updateDeployment(
          deployment.id,
          {
            status: 'awaiting_confirmation',
            awaitingConfirmationAt: now,
            updatedAt: now,
          },
          tx,
        );
      });

      return {
        recorded: true,
        deploymentId: deployment.id,
        attemptId: liveAttempt.id,
        status: 'awaiting_confirmation',
      };
    }

    if (input.result === 'success') {
      const versionMatches = Boolean(input.runningVersion && input.runningVersion.trim() === release.version);

      if (!versionMatches) {
        await this.database.tx(async (tx) => {
          await this.otaDeploymentsRepository.updateAttempt(
            liveAttempt.id,
            {
              status: 'failed',
              terminal: true,
              completedAt: now,
              deviceReport: reportPayload,
              error: {
                code: 'version_mismatch',
                message: `Expected runningVersion "${release.version}", got "${input.runningVersion ?? ''}"`,
              },
              updatedAt: now,
            },
            tx,
          );
          await this.otaDeploymentsRepository.updateDeployment(
            deployment.id,
            {
              status: 'failed',
              terminal: true,
              failedAt: now,
              updatedAt: now,
            },
            tx,
          );
        });

        await this.auditService.record({
          action: 'otaDeployment.deviceReport',
          result: 'failure',
          actorType: 'device',
          targetType: 'ota_deployment',
          targetId: deployment.id,
          metadata: {
            deviceId: device.id,
            reason: 'version_mismatch',
            expectedVersion: release.version,
            runningVersion: input.runningVersion ?? null,
          },
        });

        return {
          recorded: true,
          deploymentId: deployment.id,
          attemptId: liveAttempt.id,
          status: 'failed',
        };
      }

      // Verified success + matching runningVersion -> update Device.currentFirmwareReleaseId!
      await this.database.tx(async (tx) => {
        await this.otaDeploymentsRepository.updateAttempt(
          liveAttempt.id,
          {
            status: 'reported_success',
            terminal: true,
            completedAt: now,
            deviceReport: reportPayload,
            updatedAt: now,
          },
          tx,
        );
        await this.otaDeploymentsRepository.updateDeployment(
          deployment.id,
          {
            status: 'succeeded',
            terminal: true,
            completedAt: now,
            updatedAt: now,
          },
          tx,
        );
        await this.devicesRepository.updateById(
          device.id,
          { currentFirmwareReleaseId: release.id, updatedAt: now },
          tx,
        );
      });

      await this.auditService.record({
        action: 'otaDeployment.deviceReport',
        result: 'success',
        actorType: 'device',
        targetType: 'ota_deployment',
        targetId: deployment.id,
        metadata: { deviceId: device.id, firmwareReleaseId: release.id, runningVersion: release.version },
      });

      return {
        recorded: true,
        deploymentId: deployment.id,
        attemptId: liveAttempt.id,
        status: 'succeeded',
      };
    }

    // failure report
    await this.database.tx(async (tx) => {
      await this.otaDeploymentsRepository.updateAttempt(
        liveAttempt.id,
        {
          status: 'reported_failure',
          terminal: true,
          completedAt: now,
          deviceReport: reportPayload,
          error: {
            code: (input.errorCode ?? 'DEVICE_FAILURE').slice(0, 40),
            message: (input.errorMessage ?? 'Device reported OTA failure').slice(0, 300),
          },
          updatedAt: now,
        },
        tx,
      );
      await this.otaDeploymentsRepository.updateDeployment(
        deployment.id,
        {
          status: 'failed',
          terminal: true,
          failedAt: now,
          updatedAt: now,
        },
        tx,
      );
    });

    await this.auditService.record({
      action: 'otaDeployment.deviceReport',
      result: 'failure',
      actorType: 'device',
      targetType: 'ota_deployment',
      targetId: deployment.id,
      metadata: { deviceId: device.id, errorCode: input.errorCode ?? null },
    });

    return {
      recorded: true,
      deploymentId: deployment.id,
      attemptId: liveAttempt.id,
      status: 'failed',
    };
  }
}
