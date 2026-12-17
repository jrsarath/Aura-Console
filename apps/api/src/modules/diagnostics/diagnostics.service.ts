import { createHash } from 'node:crypto';
import {
  deriveDeviceHealth,
  DIAGNOSTIC_THRESHOLDS,
  type DeviceDiagnosticEventDto,
  type DeviceDiagnosticsDetailDto,
  type DeviceFreshnessState,
  type DeviceHealthStatus,
  type FleetDeviceHealthDto,
  type FleetHealthResponseDto,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { getRequestContext } from '@/common/http/requestContext';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import type {
  CreateOperatorNoteDto,
  FleetHealthQueryDto,
  IngestDiagnosticsDto,
} from './diagnostics.dto';
import { toDeviceDiagnosticEventDto, toDeviceHealthReportDto } from './diagnostics.mapper';
import { DiagnosticsRepository } from './diagnostics.repository';

function stripControlChars(value: string): string {
  // Remove ASCII control characters except standard space (0x20)
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i]!;
    }
  }
  return out.trim();
}

@Injectable()
export class DiagnosticsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: DiagnosticsRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Unauthenticated device telemetry ingestion (`POST /aura/diagnostics`, Spec §6).
   * - Unknown device -> audits rejection and returns `{ recorded: false }` (202 to avoid enumeration).
   * - Retired device -> audits rejection and throws 409.
   * - Accepted check-ins are NOT audited to prevent log exhaustion.
   */
  async ingestDeviceReport(input: IngestDiagnosticsDto): Promise<{
    recorded: boolean;
    reportId?: string;
    eventsRecorded?: number;
  }> {
    const publicDeviceId = stripControlChars(input.publicDeviceId);
    const device = await this.devicesRepository.findByPublicDeviceId(publicDeviceId);

    if (!device) {
      await this.auditService.record({
        actorType: 'device',
        action: 'diagnostics.reportRejected',
        result: 'failure',
        targetType: 'device',
        targetId: null,
        metadata: { publicDeviceId, reason: 'unknown_device' },
      });
      return { recorded: false };
    }

    if (device.status === 'retired') {
      await this.auditService.record({
        actorType: 'device',
        action: 'diagnostics.reportRejected',
        result: 'failure',
        targetType: 'device',
        targetId: device.id,
        metadata: { publicDeviceId, reason: 'device_retired' },
      });
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'Retired devices cannot submit diagnostic check-ins',
      );
    }

    const now = new Date();
    let deviceTs: Date | null = null;
    let clockSkewSeconds = 0;
    if (input.deviceTimestamp) {
      const parsed = new Date(input.deviceTimestamp);
      if (!Number.isNaN(parsed.getTime())) {
        deviceTs = parsed;
        clockSkewSeconds = Math.round((parsed.getTime() - now.getTime()) / 1000);
        // Ignore future deviceTimestamp > 15 min ahead for freshness (always use server `now`)
        if (parsed.getTime() - now.getTime() > DIAGNOSTIC_THRESHOLDS.CLOCK_SKEW_MAX_FUTURE_MS) {
          deviceTs = parsed;
        }
      }
    }

    const rawReportDigest = createHash('sha256')
      .update(JSON.stringify(input), 'utf8')
      .digest('hex');

    const { report, eventsCount } = await this.database.tx(async (tx) => {
      const upserted = await this.repository.upsertHealthReport(
        {
          id: generateUuidV7(),
          deviceId: device.id,
          trustLevel: 'unauthenticated',
          firmwareVersion: input.firmwareVersion ? stripControlChars(input.firmwareVersion) : null,
          uptimeSeconds: input.uptimeSeconds ?? null,
          freeHeapBytes: input.freeHeapBytes ?? null,
          minFreeHeapBytes: input.minFreeHeapBytes ?? null,
          rssiDbm: input.rssiDbm ?? null,
          ipAddress: input.ipAddress ? stripControlChars(input.ipAddress) : null,
          resetReason: input.resetReason ?? null,
          clockSkewSeconds,
          rawReportDigest,
          deviceTimestamp: deviceTs,
          reportedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );

      const eventRows = (input.events ?? [])
        .slice(0, DIAGNOSTIC_THRESHOLDS.MAX_EVENTS_PER_CHECKIN)
        .map((ev) => ({
          id: generateUuidV7(),
          deviceId: device.id,
          category: ev.category,
          severity: ev.severity,
          message: stripControlChars(ev.message),
          trustLevel: 'unauthenticated' as const,
          recordedByEmail: null,
          metadata: ev.metadata ?? null,
          occurredAt: ev.occurredAt ? new Date(ev.occurredAt) : now,
          createdAt: now,
        }));

      await this.repository.insertEvents(eventRows, tx);
      return { report: upserted, eventsCount: eventRows.length };
    });

    return {
      recorded: true,
      reportId: report.id,
      eventsRecorded: eventsCount,
    };
  }

  async getFleetHealth(query: FleetHealthQueryDto): Promise<FleetHealthResponseDto> {
    const rows = await this.repository.listActiveDevicesWithReports(query.productId);
    const now = new Date();

    const distribution: Record<DeviceHealthStatus, number> = {
      healthy: 0,
      warning: 0,
      error: 0,
      stale: 0,
      unknown: 0,
    };

    const items: FleetDeviceHealthDto[] = [];
    const searchLower = query.search?.trim().toLowerCase();

    for (const { device, report } of rows) {
      const derived = deriveDeviceHealth(
        report
          ? {
              reportedAt: report.reportedAt,
              uptimeSeconds: report.uptimeSeconds,
              freeHeapBytes: report.freeHeapBytes,
              minFreeHeapBytes: report.minFreeHeapBytes,
              rssiDbm: report.rssiDbm,
              resetReason: report.resetReason,
            }
          : null,
        now,
      );

      distribution[derived.healthStatus] += 1;

      if (query.healthStatus && derived.healthStatus !== query.healthStatus) continue;
      if (query.freshness && derived.freshness !== (query.freshness as DeviceFreshnessState)) continue;
      if (
        searchLower &&
        !device.publicDeviceId.toLowerCase().includes(searchLower) &&
        !(device.serialNumber?.toLowerCase().includes(searchLower) ?? false) &&
        !(report?.firmwareVersion?.toLowerCase().includes(searchLower) ?? false)
      ) {
        continue;
      }

      items.push({
        deviceId: device.id,
        publicDeviceId: device.publicDeviceId,
        productId: device.productId,
        status: device.status,
        healthStatus: derived.healthStatus,
        freshness: derived.freshness,
        reasons: derived.reasons,
        firmwareVersion: report?.firmwareVersion ?? null,
        rssiDbm: report?.rssiDbm ?? null,
        freeHeapBytes: report?.freeHeapBytes ?? null,
        reportedAt: report ? report.reportedAt.toISOString() : null,
      });
    }

    return { distribution, items };
  }

  async getDeviceDiagnostics(deviceId: string): Promise<DeviceDiagnosticsDetailDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${deviceId} not found`);
    }

    const report = await this.repository.findReportByDeviceId(deviceId);
    const events = await this.repository.listRecentEventsByDeviceId(deviceId, 20);
    const now = new Date();

    const derived = deriveDeviceHealth(
      report
        ? {
            reportedAt: report.reportedAt,
            uptimeSeconds: report.uptimeSeconds,
            freeHeapBytes: report.freeHeapBytes,
            minFreeHeapBytes: report.minFreeHeapBytes,
            rssiDbm: report.rssiDbm,
            resetReason: report.resetReason,
          }
        : null,
      now,
    );

    return {
      deviceId: device.id,
      publicDeviceId: device.publicDeviceId,
      status: device.status,
      provisioningStatus: device.provisioningStatus,
      commissioningStatus: device.commissioningStatus,
      health: derived,
      latestReport: report ? toDeviceHealthReportDto(report, now) : null,
      recentEvents: events.map(toDeviceDiagnosticEventDto),
    };
  }

  async addOperatorNote(
    deviceId: string,
    input: CreateOperatorNoteDto,
  ): Promise<DeviceDiagnosticEventDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Device ${deviceId} not found`);
    }

    const ctx = getRequestContext();
    const now = new Date();
    const [created] = await this.repository.insertEvents([
      {
        id: generateUuidV7(),
        deviceId: device.id,
        category: 'operator_note',
        severity: input.severity ?? 'info',
        message: stripControlChars(input.message),
        trustLevel: 'operator',
        recordedByEmail: ctx?.actor?.email ?? null,
        metadata: input.metadata ?? null,
        occurredAt: now,
        createdAt: now,
      },
    ]);

    await this.auditService.record({
      action: 'diagnostics.operatorNote',
      result: 'success',
      targetType: 'device',
      targetId: device.id,
      metadata: { eventId: created!.id, severity: created!.severity },
    });

    return toDeviceDiagnosticEventDto(created!);
  }
}
