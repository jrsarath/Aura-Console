import { deriveDeviceHealth, DIAGNOSTIC_THRESHOLDS } from '@aura/contracts';
import { describe, expect, it } from 'vitest';

describe('M18 deriveDeviceHealth boundary matrix (Spec §6)', () => {
  const now = new Date('2026-12-18T12:00:00.000Z');

  it('returns unknown when no report has been received', () => {
    const res = deriveDeviceHealth(null, now);
    expect(res.healthStatus).toBe('unknown');
    expect(res.freshness).toBe('unknown');
    expect(res.reasons).toContain('no_telemetry_received');
  });

  it('evaluates exact boundary values for freshness, heap, RSSI, and reset reasons', () => {
    // Exactly 15 min old -> fresh & healthy
    const at15m = new Date(now.getTime() - DIAGNOSTIC_THRESHOLDS.FRESH_WINDOW_MS);
    expect(
      deriveDeviceHealth(
        {
          reportedAt: at15m,
          uptimeSeconds: 1000,
          freeHeapBytes: DIAGNOSTIC_THRESHOLDS.HEAP_WARNING_BYTES, // exactly 20 KiB -> healthy
          minFreeHeapBytes: 18_000,
          rssiDbm: DIAGNOSTIC_THRESHOLDS.RSSI_WARNING_DBM, // exactly -85 dBm -> healthy
          resetReason: 'power_on',
        },
        now,
      ),
    ).toEqual({ healthStatus: 'healthy', freshness: 'fresh', reasons: [] });

    // Exactly 24h + 1ms -> stale
    const over24h = new Date(now.getTime() - DIAGNOSTIC_THRESHOLDS.STALE_AFTER_MS - 1);
    const staleRes = deriveDeviceHealth(
      {
        reportedAt: over24h,
        uptimeSeconds: 1000,
        freeHeapBytes: 50_000,
        minFreeHeapBytes: 40_000,
        rssiDbm: -60,
        resetReason: 'power_on',
      },
      now,
    );
    expect(staleRes.healthStatus).toBe('stale');
    expect(staleRes.freshness).toBe('stale');

    // Heap 1 byte below 20 KiB -> warning
    const warnHeap = deriveDeviceHealth(
      {
        reportedAt: now,
        uptimeSeconds: 100,
        freeHeapBytes: DIAGNOSTIC_THRESHOLDS.HEAP_WARNING_BYTES - 1,
        minFreeHeapBytes: 15_000,
        rssiDbm: -65,
        resetReason: 'power_on',
      },
      now,
    );
    expect(warnHeap.healthStatus).toBe('warning');
    expect(warnHeap.reasons).toContain('low_heap');

    // Heap 1 byte below 10 KiB -> error (precedence over warning & stale)
    const errHeap = deriveDeviceHealth(
      {
        reportedAt: over24h,
        uptimeSeconds: 100,
        freeHeapBytes: DIAGNOSTIC_THRESHOLDS.HEAP_ERROR_BYTES - 1,
        minFreeHeapBytes: 8_000,
        rssiDbm: -92,
        resetReason: 'panic',
      },
      now,
    );
    expect(errHeap.healthStatus).toBe('error');
    expect(errHeap.reasons).toContain('critical_low_heap');
    expect(errHeap.reasons).toContain('reset_reason_panic');
    expect(errHeap.reasons).toContain('weak_wifi_rssi');

    // RSSI -86 dBm -> warning
    const weakWifi = deriveDeviceHealth(
      {
        reportedAt: now,
        uptimeSeconds: 100,
        freeHeapBytes: 50_000,
        minFreeHeapBytes: 40_000,
        rssiDbm: DIAGNOSTIC_THRESHOLDS.RSSI_WARNING_DBM - 1,
        resetReason: 'software_reset',
      },
      now,
    );
    expect(weakWifi.healthStatus).toBe('warning');
    expect(weakWifi.reasons).toContain('weak_wifi_rssi');
  });
});
