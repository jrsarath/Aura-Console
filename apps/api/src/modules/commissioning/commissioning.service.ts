import {
  canTransition,
  COMMISSIONING_SESSION_TRANSITIONS,
  type CommissioningAttemptDto,
  type CommissioningEligibilityDto,
  type CommissioningSessionDto,
  type CommissioningSessionStatus,
  type MatterControllerInfoDto,
  type MatterFabricDto,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { getRequestContext } from '@/common/http/requestContext';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { MatterIdentitiesRepository } from '@/modules/matterIdentities/matterIdentities.repository';
import type {
  CreateCommissioningSessionDto,
  ReconcileCommissioningSessionDto,
  RecordCommissioningResultDto,
} from './commissioning.dto';
import {
  toCommissioningAttemptDto,
  toCommissioningSessionDto,
  toMatterFabricDto,
} from './commissioning.mapper';
import { CommissioningRepository } from './commissioning.repository';
import { findMatterController, MATTER_CONTROLLERS_CATALOGUE } from './controllers';

const ELIGIBLE_DEVICE_STATUSES = new Set(['provisioned', 'verified', 'ready']);
const ELIGIBLE_IDENTITY_STATUSES = new Set(['credential_issued', 'verified']);

@Injectable()
export class CommissioningService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: CommissioningRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly matterIdentitiesRepository: MatterIdentitiesRepository,
    private readonly auditService: AuditService,
  ) {}

  listControllers(): readonly MatterControllerInfoDto[] {
    return MATTER_CONTROLLERS_CATALOGUE;
  }

  async listFabrics(): Promise<MatterFabricDto[]> {
    const rows = await this.repository.listFabrics();
    return rows.map(toMatterFabricDto);
  }

  async listSessions(filter: {
    deviceId?: string;
    status?: CommissioningSessionStatus;
  }): Promise<CommissioningSessionDto[]> {
    const rows = await this.repository.listSessions(filter);
    return rows.map(toCommissioningSessionDto);
  }

  async getSessionById(id: string): Promise<CommissioningSessionDto> {
    const row = await this.repository.findSessionById(id);
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `Commissioning session ${id} not found`,
      );
    }
    return toCommissioningSessionDto(row);
  }

  async listAttempts(sessionId: string): Promise<CommissioningAttemptDto[]> {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `Commissioning session ${sessionId} not found`,
      );
    }
    const rows = await this.repository.listAttemptsBySessionId(sessionId);
    return rows.map(toCommissioningAttemptDto);
  }

  async checkEligibility(deviceId: string): Promise<CommissioningEligibilityDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${deviceId} not found`);
    }

    const reasons: string[] = [];
    if (device.status === 'retired') {
      reasons.push('device_retired');
    } else if (!ELIGIBLE_DEVICE_STATUSES.has(device.status)) {
      reasons.push('device_not_provisioned');
    }

    const identity = await this.matterIdentitiesRepository.findCurrentByDeviceId(device.id);
    if (!identity) {
      reasons.push('matter_identity_missing');
    } else if (!ELIGIBLE_IDENTITY_STATUSES.has(identity.status)) {
      reasons.push('matter_identity_not_issued');
    }

    const liveSession = await this.repository.findLiveSessionByDeviceId(device.id);
    if (liveSession) {
      if (liveSession.status === 'outcome_unknown') {
        reasons.push('outcome_unknown_requires_reconciliation');
      } else {
        reasons.push('active_commissioning_session_exists');
      }
    }

    return {
      deviceId: device.id,
      eligible: reasons.length === 0,
      reasons,
    };
  }

  async createSession(input: CreateCommissioningSessionDto): Promise<CommissioningSessionDto> {
    const controllerId = input.controllerId ?? 'manual-operator';
    const controller = findMatterController(controllerId);
    if (!controller) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        `Unknown Matter controller "${controllerId}"`,
      );
    }
    if (!controller.available) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'CONTROLLER_INTEGRATION_UNAVAILABLE',
        `Matter controller "${controllerId}" is not available; refusing to fall back to manual-operator`,
      );
    }

    const eligibility = await this.checkEligibility(input.deviceId);
    if (!eligibility.eligible) {
      if (eligibility.reasons.includes('outcome_unknown_requires_reconciliation')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'OUTCOME_REQUIRES_RECONCILIATION',
          'Device has an unreconciled outcome_unknown commissioning session; reconcile it before starting a new session',
          { details: { reasons: eligibility.reasons } },
        );
      }
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Device is not eligible for commissioning: ${eligibility.reasons.join(', ')}`,
        { details: { reasons: eligibility.reasons } },
      );
    }

    const identity = await this.matterIdentitiesRepository.findCurrentByDeviceId(input.deviceId);
    const ctx = getRequestContext();
    const now = new Date();

    const created = await this.database.tx(async (tx) => {
      const session = await this.repository.createSession(
        {
          id: generateUuidV7(),
          deviceId: input.deviceId,
          matterIdentityId: identity!.id,
          controllerId: controller.id,
          status: 'requested',
          terminal: false,
          sourceType: controller.sourceType,
          fabricId: null,
          fabricReference: null,
          nodeReference: null,
          attemptCount: 0,
          requestedByEmail: ctx?.actor?.email ?? null,
          reconciledByEmail: null,
          reconciledAt: null,
          reconciliationNotes: null,
          lastError: null,
          startedAt: null,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      // IMPORTANT (Spec §2.8): Commissioning NEVER mutates Device.status or firmware — ONLY commissioningStatus!
      await this.devicesRepository.updateById(
        input.deviceId,
        { commissioningStatus: 'pending', updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.create',
          result: 'success',
          targetType: 'commissioning_session',
          targetId: session.id,
          metadata: {
            deviceId: session.deviceId,
            controllerId: session.controllerId,
            sourceType: session.sourceType,
          },
        },
        { tx },
      );

      return session;
    });

    return toCommissioningSessionDto(created);
  }

  async start(id: string): Promise<{
    session: CommissioningSessionDto;
    attempt: CommissioningAttemptDto;
  }> {
    const ctx = getRequestContext();
    const result = await this.database.tx(async (tx) => {
      const session = await this.repository.findSessionByIdForUpdate(id, tx);
      if (!session) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          `Commissioning session ${id} not found`,
        );
      }
      if (!canTransition(COMMISSIONING_SESSION_TRANSITIONS, session.status, 'in_progress')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot start commissioning session in state ${session.status}`,
        );
      }

      const now = new Date();
      const attemptNumber = session.attemptCount + 1;
      const attempt = await this.repository.createAttempt(
        {
          id: generateUuidV7(),
          sessionId: session.id,
          deviceId: session.deviceId,
          attemptNumber,
          status: 'started',
          sourceType: session.sourceType,
          startedAt: now,
          completedAt: null,
          recordedByEmail: ctx?.actor?.email ?? null,
          notes: null,
          errorCode: null,
          createdAt: now,
        },
        tx,
      );

      const updated = (await this.repository.updateSession(
        session.id,
        {
          status: 'in_progress',
          attemptCount: attemptNumber,
          startedAt: now,
          updatedAt: now,
        },
        tx,
      ))!;

      await this.devicesRepository.updateById(
        session.deviceId,
        { commissioningStatus: 'commissioning', updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.start',
          result: 'success',
          targetType: 'commissioning_session',
          targetId: updated.id,
          metadata: { deviceId: updated.deviceId, attemptNumber },
        },
        { tx },
      );

      return { session: updated, attempt };
    });

    return {
      session: toCommissioningSessionDto(result.session),
      attempt: toCommissioningAttemptDto(result.attempt),
    };
  }

  async recordResult(
    id: string,
    input: RecordCommissioningResultDto,
  ): Promise<CommissioningSessionDto> {
    const ctx = getRequestContext();
    const updated = await this.database.tx(async (tx) => {
      const session = await this.repository.findSessionByIdForUpdate(id, tx);
      if (!session) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          `Commissioning session ${id} not found`,
        );
      }
      if (!canTransition(COMMISSIONING_SESSION_TRANSITIONS, session.status, input.outcome)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot record outcome ${input.outcome} for session in state ${session.status}`,
        );
      }

      const now = new Date();
      let fabricId: string | null = session.fabricId;
      if (input.outcome === 'succeeded' && input.fabricReference?.trim()) {
        const fabric = await this.repository.upsertFabric(
          session.controllerId,
          input.fabricReference.trim(),
          tx,
        );
        fabricId = fabric.id;
        await this.auditService.record(
          {
            action: 'matterFabric.observe',
            result: 'success',
            targetType: 'matter_fabric',
            targetId: fabric.id,
            metadata: {
              controllerId: fabric.controllerId,
              externalReference: fabric.externalReference,
              deviceId: session.deviceId,
            },
          },
          { tx },
        );
      }

      const latestAttempt = await this.repository.findLatestAttemptBySessionId(session.id, tx);
      if (latestAttempt && latestAttempt.status === 'started') {
        await this.repository.updateAttempt(
          latestAttempt.id,
          {
            status: input.outcome,
            completedAt: now,
            recordedByEmail: ctx?.actor?.email ?? null,
            notes: input.notes ?? null,
            errorCode: input.errorCode ?? null,
          },
          tx,
        );
      }

      const nextSession = (await this.repository.updateSession(
        session.id,
        {
          status: input.outcome,
          terminal: input.outcome === 'succeeded',
          fabricId,
          fabricReference: input.fabricReference?.trim() ?? session.fabricReference,
          nodeReference: input.nodeReference?.trim() ?? session.nodeReference,
          lastError:
            input.outcome === 'failed'
              ? { code: input.errorCode ?? 'COMMISSIONING_FAILED', message: input.notes ?? 'Failed' }
              : null,
          completedAt: input.outcome === 'succeeded' ? now : session.completedAt,
          updatedAt: now,
        },
        tx,
      ))!;

      const nextCommissioningStatus =
        input.outcome === 'succeeded'
          ? 'commissioned'
          : input.outcome === 'outcome_unknown'
            ? 'outcome_unknown'
            : 'failed';

      await this.devicesRepository.updateById(
        session.deviceId,
        { commissioningStatus: nextCommissioningStatus, updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.result',
          result: input.outcome === 'succeeded' ? 'success' : 'failure',
          targetType: 'commissioning_session',
          targetId: nextSession.id,
          metadata: {
            deviceId: session.deviceId,
            outcome: input.outcome,
            sourceType: session.sourceType,
            fabricReference: nextSession.fabricReference,
          },
        },
        { tx },
      );

      return nextSession;
    });

    return toCommissioningSessionDto(updated);
  }

  async reconcile(
    id: string,
    input: ReconcileCommissioningSessionDto,
  ): Promise<CommissioningSessionDto> {
    const ctx = getRequestContext();
    const updated = await this.database.tx(async (tx) => {
      const session = await this.repository.findSessionByIdForUpdate(id, tx);
      if (!session) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          `Commissioning session ${id} not found`,
        );
      }
      if (session.status !== 'outcome_unknown') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Only outcome_unknown sessions can be reconciled (current: ${session.status})`,
        );
      }

      const now = new Date();
      let fabricId: string | null = session.fabricId;
      if (input.outcome === 'succeeded' && input.fabricReference?.trim()) {
        const fabric = await this.repository.upsertFabric(
          session.controllerId,
          input.fabricReference.trim(),
          tx,
        );
        fabricId = fabric.id;
      }

      const reconciled = (await this.repository.updateSession(
        session.id,
        {
          status: input.outcome,
          terminal: input.outcome === 'succeeded',
          fabricId,
          fabricReference: input.fabricReference?.trim() ?? session.fabricReference,
          nodeReference: input.nodeReference?.trim() ?? session.nodeReference,
          reconciledByEmail: ctx?.actor?.email ?? null,
          reconciledAt: now,
          reconciliationNotes: input.notes.trim(),
          completedAt: input.outcome === 'succeeded' ? now : session.completedAt,
          updatedAt: now,
        },
        tx,
      ))!;

      await this.devicesRepository.updateById(
        session.deviceId,
        {
          commissioningStatus: input.outcome === 'succeeded' ? 'commissioned' : 'failed',
          updatedAt: now,
        },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.reconcile',
          result: input.outcome === 'succeeded' ? 'success' : 'failure',
          targetType: 'commissioning_session',
          targetId: reconciled.id,
          metadata: {
            deviceId: session.deviceId,
            outcome: input.outcome,
            notes: input.notes.trim(),
          },
        },
        { tx },
      );

      return reconciled;
    });

    return toCommissioningSessionDto(updated);
  }

  async cancel(id: string): Promise<CommissioningSessionDto> {
    const updated = await this.database.tx(async (tx) => {
      const session = await this.repository.findSessionByIdForUpdate(id, tx);
      if (!session) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          `Commissioning session ${id} not found`,
        );
      }
      if (session.status === 'outcome_unknown') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'OUTCOME_REQUIRES_RECONCILIATION',
          'Cannot cancel an outcome_unknown session; it must be explicitly reconciled',
        );
      }
      if (!canTransition(COMMISSIONING_SESSION_TRANSITIONS, session.status, 'cancelled')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Cannot cancel commissioning session in state ${session.status}`,
        );
      }

      const now = new Date();
      const latestAttempt = await this.repository.findLatestAttemptBySessionId(session.id, tx);
      if (latestAttempt && latestAttempt.status === 'started') {
        await this.repository.updateAttempt(
          latestAttempt.id,
          { status: 'cancelled', completedAt: now },
          tx,
        );
      }

      const cancelled = (await this.repository.updateSession(
        session.id,
        {
          status: 'cancelled',
          terminal: true,
          completedAt: now,
          updatedAt: now,
        },
        tx,
      ))!;

      await this.devicesRepository.updateById(
        session.deviceId,
        { commissioningStatus: 'not_started', updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.cancel',
          result: 'success',
          targetType: 'commissioning_session',
          targetId: cancelled.id,
          metadata: { deviceId: session.deviceId },
        },
        { tx },
      );

      return cancelled;
    });

    return toCommissioningSessionDto(updated);
  }

  async retry(id: string): Promise<CommissioningSessionDto> {
    const updated = await this.database.tx(async (tx) => {
      const session = await this.repository.findSessionByIdForUpdate(id, tx);
      if (!session) {
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          `Commissioning session ${id} not found`,
        );
      }
      if (session.status === 'outcome_unknown') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'OUTCOME_REQUIRES_RECONCILIATION',
          'Cannot retry an outcome_unknown session until it is reconciled',
        );
      }
      if (!canTransition(COMMISSIONING_SESSION_TRANSITIONS, session.status, 'requested')) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          `Only failed commissioning sessions can be retried (current: ${session.status})`,
        );
      }

      const now = new Date();
      const retried = (await this.repository.updateSession(
        session.id,
        {
          status: 'requested',
          terminal: false,
          lastError: null,
          updatedAt: now,
        },
        tx,
      ))!;

      await this.devicesRepository.updateById(
        session.deviceId,
        { commissioningStatus: 'pending', updatedAt: now },
        tx,
      );

      await this.auditService.record(
        {
          action: 'commissioning.retry',
          result: 'success',
          targetType: 'commissioning_session',
          targetId: retried.id,
          metadata: { deviceId: session.deviceId, attemptCount: retried.attemptCount },
        },
        { tx },
      );

      return retried;
    });

    return toCommissioningSessionDto(updated);
  }
}
