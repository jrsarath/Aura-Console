import {
  DIAGNOSTIC_CATEGORIES,
  DIAGNOSTIC_SEVERITIES,
  RESET_REASONS,
  type DiagnosticCategory,
  type DiagnosticSeverity,
  type ResetReason,
} from '@aura/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';

export const deviceHealthReports = pgTable(
  'device_health_reports',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    trustLevel: text('trust_level').$type<'unauthenticated'>().notNull().default('unauthenticated'),
    firmwareVersion: text('firmware_version'),
    uptimeSeconds: integer('uptime_seconds'),
    freeHeapBytes: integer('free_heap_bytes'),
    minFreeHeapBytes: integer('min_free_heap_bytes'),
    rssiDbm: integer('rssi_dbm'),
    ipAddress: text('ip_address'),
    resetReason: text('reset_reason').$type<ResetReason | null>(),
    clockSkewSeconds: integer('clock_skew_seconds').notNull().default(0),
    rawReportDigest: text('raw_report_digest').notNull(),
    deviceTimestamp: timestamp('device_timestamp', { withTimezone: true }),
    reportedAt: timestamp('reported_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('device_health_reports_device_uidx').on(table.deviceId),
    index('device_health_reports_reported_idx').on(table.reportedAt),
    check(
      'device_health_reports_reset_chk',
      sql`${table.resetReason} IS NULL OR ${table.resetReason} IN (${sql.raw(RESET_REASONS.map((v) => `'${v}'`).join(', '))})`,
    ),
  ],
);

export const deviceDiagnosticEvents = pgTable(
  'device_diagnostic_events',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    category: text('category').$type<DiagnosticCategory>().notNull(),
    severity: text('severity').$type<DiagnosticSeverity>().notNull(),
    message: text('message').notNull(),
    trustLevel: text('trust_level')
      .$type<'unauthenticated' | 'operator'>()
      .notNull()
      .default('unauthenticated'),
    recordedByEmail: text('recorded_by_email'),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('device_diag_events_device_occurred_idx').on(table.deviceId, table.occurredAt),
    index('device_diag_events_created_idx').on(table.createdAt),
    enumCheck('device_diag_events_category_chk', table.category, DIAGNOSTIC_CATEGORIES),
    enumCheck('device_diag_events_severity_chk', table.severity, DIAGNOSTIC_SEVERITIES),
  ],
);

export type DeviceHealthReportRow = typeof deviceHealthReports.$inferSelect;
export type NewDeviceHealthReportRow = typeof deviceHealthReports.$inferInsert;
export type DeviceDiagnosticEventRow = typeof deviceDiagnosticEvents.$inferSelect;
export type NewDeviceDiagnosticEventRow = typeof deviceDiagnosticEvents.$inferInsert;
