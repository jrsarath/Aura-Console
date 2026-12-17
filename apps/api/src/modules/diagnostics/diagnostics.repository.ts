import { Injectable } from '@nestjs/common';
import { desc, eq, inArray, lt, ne } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import { devices, type DeviceRow } from '@/modules/devices/devices.schema';
import {
  deviceDiagnosticEvents,
  deviceHealthReports,
  type DeviceDiagnosticEventRow,
  type DeviceHealthReportRow,
  type NewDeviceDiagnosticEventRow,
  type NewDeviceHealthReportRow,
} from './diagnostics.schema';

@Injectable()
export class DiagnosticsRepository {
  constructor(private readonly database: DatabaseService) {}

  async upsertHealthReport(
    row: NewDeviceHealthReportRow,
    tx?: AuraTransaction,
  ): Promise<DeviceHealthReportRow> {
    const db = tx ?? this.database.db;
    const [upserted] = await db
      .insert(deviceHealthReports)
      .values(row)
      .onConflictDoUpdate({
        target: deviceHealthReports.deviceId,
        set: {
          firmwareVersion: row.firmwareVersion,
          uptimeSeconds: row.uptimeSeconds,
          freeHeapBytes: row.freeHeapBytes,
          minFreeHeapBytes: row.minFreeHeapBytes,
          rssiDbm: row.rssiDbm,
          ipAddress: row.ipAddress,
          resetReason: row.resetReason,
          clockSkewSeconds: row.clockSkewSeconds,
          rawReportDigest: row.rawReportDigest,
          deviceTimestamp: row.deviceTimestamp,
          reportedAt: row.reportedAt,
          updatedAt: row.updatedAt,
        },
      })
      .returning();
    return upserted!;
  }

  async insertEvents(
    rows: NewDeviceDiagnosticEventRow[],
    tx?: AuraTransaction,
  ): Promise<DeviceDiagnosticEventRow[]> {
    if (rows.length === 0) return [];
    const db = tx ?? this.database.db;
    return db.insert(deviceDiagnosticEvents).values(rows).returning();
  }

  async findReportByDeviceId(deviceId: string): Promise<DeviceHealthReportRow | null> {
    const [row] = await this.database.db
      .select()
      .from(deviceHealthReports)
      .where(eq(deviceHealthReports.deviceId, deviceId))
      .limit(1);
    return row ?? null;
  }

  async listRecentEventsByDeviceId(
    deviceId: string,
    limit = 20,
  ): Promise<DeviceDiagnosticEventRow[]> {
    return this.database.db
      .select()
      .from(deviceDiagnosticEvents)
      .where(eq(deviceDiagnosticEvents.deviceId, deviceId))
      .orderBy(desc(deviceDiagnosticEvents.occurredAt), desc(deviceDiagnosticEvents.id))
      .limit(limit);
  }

  async listActiveDevicesWithReports(productId?: string): Promise<
    Array<{ device: DeviceRow; report: DeviceHealthReportRow | null }>
  > {
    const query = this.database.db
      .select({
        device: devices,
        report: deviceHealthReports,
      })
      .from(devices)
      .leftJoin(deviceHealthReports, eq(devices.id, deviceHealthReports.deviceId))
      .where(productId ? eq(devices.productId, productId) : ne(devices.status, 'retired'))
      .orderBy(desc(devices.updatedAt));

    const rows = await query;
    return rows.filter((r) => r.device.status !== 'retired');
  }

  async deleteEventsOlderThan(cutoff: Date, batchSize = 5000): Promise<number> {
    const toDelete = await this.database.db
      .select({ id: deviceDiagnosticEvents.id })
      .from(deviceDiagnosticEvents)
      .where(lt(deviceDiagnosticEvents.createdAt, cutoff))
      .limit(batchSize);

    if (toDelete.length === 0) return 0;

    const deleted = await this.database.db
      .delete(deviceDiagnosticEvents)
      .where(inArray(deviceDiagnosticEvents.id, toDelete.map((r) => r.id)))
      .returning({ id: deviceDiagnosticEvents.id });
    return deleted.length;
  }
}
