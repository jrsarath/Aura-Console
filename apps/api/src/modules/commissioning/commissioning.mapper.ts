import type {
  CommissioningAttemptDto,
  CommissioningSessionDto,
  MatterFabricDto,
} from '@aura/contracts';
import type {
  CommissioningAttemptRow,
  CommissioningSessionRow,
  MatterFabricRow,
} from './commissioning.schema';

export function toMatterFabricDto(row: MatterFabricRow): MatterFabricDto {
  return {
    id: row.id,
    controllerId: row.controllerId,
    externalReference: row.externalReference,
    label: row.label,
    firstObservedAt: row.firstObservedAt.toISOString(),
    lastObservedAt: row.lastObservedAt.toISOString(),
  };
}

export function toCommissioningSessionDto(row: CommissioningSessionRow): CommissioningSessionDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    matterIdentityId: row.matterIdentityId,
    controllerId: row.controllerId,
    status: row.status,
    terminal: row.terminal,
    sourceType: row.sourceType,
    fabricId: row.fabricId,
    fabricReference: row.fabricReference,
    nodeReference: row.nodeReference,
    attemptCount: row.attemptCount,
    requestedByEmail: row.requestedByEmail,
    reconciledByEmail: row.reconciledByEmail,
    reconciledAt: row.reconciledAt ? row.reconciledAt.toISOString() : null,
    reconciliationNotes: row.reconciliationNotes,
    lastError: row.lastError ?? null,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toCommissioningAttemptDto(row: CommissioningAttemptRow): CommissioningAttemptDto {
  return {
    id: row.id,
    sessionId: row.sessionId,
    deviceId: row.deviceId,
    attemptNumber: row.attemptNumber,
    status: row.status,
    sourceType: row.sourceType,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    recordedByEmail: row.recordedByEmail,
    notes: row.notes,
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
  };
}
