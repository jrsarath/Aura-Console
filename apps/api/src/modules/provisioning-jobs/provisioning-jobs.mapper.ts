import type { ProvisioningAttemptDto, ProvisioningJobDto } from '@aura/contracts';
import type { ProvisioningAttemptRow, ProvisioningJobRow } from './provisioning-jobs.schema';

/** ★13 Derived stale provisioning job threshold (30 minutes, no auto-mutation). */
export const PROVISIONING_STALE_THRESHOLD_MS = 30 * 60 * 1000;

export function isProvisioningJobStale(row: ProvisioningJobRow, now = new Date()): boolean {
  if (row.status !== 'claimed' && row.status !== 'running') {
    return false;
  }
  const reference = row.startedAt ?? row.claimedAt ?? row.updatedAt;
  return now.getTime() - reference.getTime() > PROVISIONING_STALE_THRESHOLD_MS;
}

export function toProvisioningJobDto(row: ProvisioningJobRow, now = new Date()): ProvisioningJobDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    manufacturingProfileId: row.manufacturingProfileId,
    manufacturingBatchId: row.manufacturingBatchId,
    firmwareReleaseId: row.firmwareReleaseId,
    providerId: row.providerId,
    status: row.status,
    terminal: row.terminal,
    stale: isProvisioningJobStale(row, now),
    requestedAt: row.requestedAt.toISOString(),
    requestedByUserId: row.requestedByUserId,
    requestedByEmail: row.requestedByEmail,
    claimedAt: row.claimedAt ? row.claimedAt.toISOString() : null,
    claimedByAgentId: row.claimedByAgentId,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    failedAt: row.failedAt ? row.failedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    cancelledByEmail: row.cancelledByEmail,
    attemptCount: row.attemptCount,
    lastError: row.lastError ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toProvisioningAttemptDto(row: ProvisioningAttemptRow): ProvisioningAttemptDto {
  return {
    id: row.id,
    provisioningJobId: row.provisioningJobId,
    deviceId: row.deviceId,
    attemptNumber: row.attemptNumber,
    status: row.status,
    terminal: row.terminal,
    agentId: row.agentId,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    result: row.result ?? null,
    error: row.error ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
