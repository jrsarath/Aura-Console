import {
  deriveDeviceHealth,
  type DeviceDiagnosticEventDto,
  type DeviceHealthReportDto,
} from '@aura/contracts';
import type { DeviceDiagnosticEventRow, DeviceHealthReportRow } from './diagnostics.schema';

export function toDeviceHealthReportDto(
  row: DeviceHealthReportRow,
  now = new Date(),
): DeviceHealthReportDto {
  const derived = deriveDeviceHealth(
    {
      reportedAt: row.reportedAt,
      uptimeSeconds: row.uptimeSeconds,
      freeHeapBytes: row.freeHeapBytes,
      minFreeHeapBytes: row.minFreeHeapBytes,
      rssiDbm: row.rssiDbm,
      resetReason: row.resetReason,
    },
    now,
  );

  return {
    id: row.id,
    deviceId: row.deviceId,
    trustLevel: row.trustLevel,
    firmwareVersion: row.firmwareVersion,
    uptimeSeconds: row.uptimeSeconds,
    freeHeapBytes: row.freeHeapBytes,
    minFreeHeapBytes: row.minFreeHeapBytes,
    rssiDbm: row.rssiDbm,
    ipAddress: row.ipAddress,
    resetReason: row.resetReason,
    clockSkewSeconds: row.clockSkewSeconds,
    rawReportDigest: row.rawReportDigest,
    deviceTimestamp: row.deviceTimestamp ? row.deviceTimestamp.toISOString() : null,
    reportedAt: row.reportedAt.toISOString(),
    healthStatus: derived.healthStatus,
    freshness: derived.freshness,
    reasons: derived.reasons,
  };
}

export function toDeviceDiagnosticEventDto(
  row: DeviceDiagnosticEventRow,
): DeviceDiagnosticEventDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    category: row.category,
    severity: row.severity,
    message: row.message,
    trustLevel: row.trustLevel,
    recordedByEmail: row.recordedByEmail,
    metadata: row.metadata ?? null,
    occurredAt: row.occurredAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
