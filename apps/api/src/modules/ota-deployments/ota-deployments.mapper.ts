import type {
  OtaAttemptDto,
  OtaAttemptStatus,
  OtaDeploymentDto,
  OtaDeploymentStatus,
} from '@aura/contracts';
import type { OtaAttemptRow, OtaDeploymentRow } from './ota-deployments.schema';

export function mapOtaDeploymentRowToDto(row: OtaDeploymentRow): OtaDeploymentDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    firmwareReleaseId: row.firmwareReleaseId,
    status: row.status as OtaDeploymentStatus,
    terminal: row.terminal,
    requestedAt: row.requestedAt.toISOString(),
    requestedByUserId: row.requestedByUserId,
    requestedByEmail: row.requestedByEmail,
    awaitingConfirmationAt: row.awaitingConfirmationAt ? row.awaitingConfirmationAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    failedAt: row.failedAt ? row.failedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    cancelledByEmail: row.cancelledByEmail,
    attemptCount: row.attemptCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapOtaAttemptRowToDto(row: OtaAttemptRow): OtaAttemptDto {
  return {
    id: row.id,
    deploymentId: row.deploymentId,
    deviceId: row.deviceId,
    firmwareReleaseId: row.firmwareReleaseId,
    attemptNumber: row.attemptNumber,
    status: row.status as OtaAttemptStatus,
    terminal: row.terminal,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    httpDelivery: row.httpDelivery,
    deviceReport: row.deviceReport,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
