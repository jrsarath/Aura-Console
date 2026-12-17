import type {
  DeviceFreshnessState,
  DeviceHealthStatus,
  DiagnosticCategory,
  DiagnosticSeverity,
  ResetReason,
} from './domains.js';

export const DIAGNOSTIC_THRESHOLDS = {
  FRESH_WINDOW_MS: 15 * 60 * 1000,
  STALE_AFTER_MS: 24 * 60 * 60 * 1000,
  CLOCK_SKEW_MAX_FUTURE_MS: 15 * 60 * 1000,
  HEAP_ERROR_BYTES: 10 * 1024,
  HEAP_WARNING_BYTES: 20 * 1024,
  RSSI_WARNING_DBM: -85,
  MAX_EVENTS_PER_CHECKIN: 10,
} as const;

export interface DeviceHealthDerivationInput {
  reportedAt: Date | string;
  uptimeSeconds: number | null;
  freeHeapBytes: number | null;
  minFreeHeapBytes: number | null;
  rssiDbm: number | null;
  resetReason: ResetReason | null;
  recentCriticalCount?: number;
  recentErrorCount?: number;
  recentWarningCount?: number;
}

export interface DerivedDeviceHealth {
  healthStatus: DeviceHealthStatus;
  freshness: DeviceFreshnessState;
  reasons: string[];
}

/**
 * Pure fleet health derivation (Spec §6):
 * Precedence: unknown (no report) -> error -> warning -> stale -> healthy.
 */
export function deriveDeviceHealth(
  input: DeviceHealthDerivationInput | null,
  now = new Date(),
): DerivedDeviceHealth {
  if (!input) {
    return {
      healthStatus: 'unknown',
      freshness: 'unknown',
      reasons: ['no_telemetry_received'],
    };
  }

  const reportedAtMs =
    typeof input.reportedAt === 'string'
      ? new Date(input.reportedAt).getTime()
      : input.reportedAt.getTime();
  const ageMs = Math.max(0, now.getTime() - reportedAtMs);

  const freshness: DeviceFreshnessState =
    ageMs <= DIAGNOSTIC_THRESHOLDS.FRESH_WINDOW_MS
      ? 'fresh'
      : ageMs > DIAGNOSTIC_THRESHOLDS.STALE_AFTER_MS
        ? 'stale'
        : 'fresh';

  const errorReasons: string[] = [];
  const warningReasons: string[] = [];

  if (input.resetReason === 'panic' || input.resetReason === 'wdt_reset' || input.resetReason === 'brownout') {
    errorReasons.push(`reset_reason_${input.resetReason}`);
  }
  if (input.freeHeapBytes !== null && input.freeHeapBytes < DIAGNOSTIC_THRESHOLDS.HEAP_ERROR_BYTES) {
    errorReasons.push('critical_low_heap');
  } else if (
    input.freeHeapBytes !== null &&
    input.freeHeapBytes < DIAGNOSTIC_THRESHOLDS.HEAP_WARNING_BYTES
  ) {
    warningReasons.push('low_heap');
  }
  if ((input.recentCriticalCount ?? 0) > 0 || (input.recentErrorCount ?? 0) > 0) {
    errorReasons.push('recent_error_events');
  }
  if ((input.recentWarningCount ?? 0) > 0) {
    warningReasons.push('recent_warning_events');
  }
  if (input.rssiDbm !== null && input.rssiDbm < DIAGNOSTIC_THRESHOLDS.RSSI_WARNING_DBM) {
    warningReasons.push('weak_wifi_rssi');
  }

  if (errorReasons.length > 0) {
    return {
      healthStatus: 'error',
      freshness,
      reasons: [...errorReasons, ...warningReasons],
    };
  }
  if (warningReasons.length > 0) {
    return {
      healthStatus: 'warning',
      freshness,
      reasons: warningReasons,
    };
  }
  if (ageMs > DIAGNOSTIC_THRESHOLDS.STALE_AFTER_MS) {
    return {
      healthStatus: 'stale',
      freshness: 'stale',
      reasons: ['telemetry_stale'],
    };
  }

  return {
    healthStatus: 'healthy',
    freshness,
    reasons: [],
  };
}

export interface DeviceHealthReportDto {
  id: string;
  deviceId: string;
  trustLevel: 'unauthenticated';
  firmwareVersion: string | null;
  uptimeSeconds: number | null;
  freeHeapBytes: number | null;
  minFreeHeapBytes: number | null;
  rssiDbm: number | null;
  ipAddress: string | null;
  resetReason: ResetReason | null;
  clockSkewSeconds: number;
  rawReportDigest: string;
  deviceTimestamp: string | null;
  reportedAt: string;
  healthStatus: DeviceHealthStatus;
  freshness: DeviceFreshnessState;
  reasons: string[];
}

export interface DeviceDiagnosticEventDto {
  id: string;
  deviceId: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  message: string;
  trustLevel: 'unauthenticated' | 'operator';
  recordedByEmail: string | null;
  metadata: Record<string, unknown> | null;
  occurredAt: string;
  createdAt: string;
}

export interface FleetDeviceHealthDto {
  deviceId: string;
  publicDeviceId: string;
  productId: string;
  status: string;
  healthStatus: DeviceHealthStatus;
  freshness: DeviceFreshnessState;
  reasons: string[];
  firmwareVersion: string | null;
  rssiDbm: number | null;
  freeHeapBytes: number | null;
  reportedAt: string | null;
}

export interface FleetHealthResponseDto {
  distribution: Record<DeviceHealthStatus, number>;
  items: FleetDeviceHealthDto[];
}

export interface DeviceDiagnosticsDetailDto {
  deviceId: string;
  publicDeviceId: string;
  status: string;
  provisioningStatus: string;
  commissioningStatus: string;
  health: DerivedDeviceHealth;
  latestReport: DeviceHealthReportDto | null;
  recentEvents: DeviceDiagnosticEventDto[];
}
