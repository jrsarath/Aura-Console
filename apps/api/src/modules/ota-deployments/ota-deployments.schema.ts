import {
  OTA_ATTEMPT_STATUSES,
  OTA_DEPLOYMENT_STATUSES,
  type OtaDeviceReportResult,
} from '@aura/contracts';
import { desc, sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';
import { firmwareReleases } from '@/modules/firmware-releases/firmware-releases.schema';

export const otaDeployments = pgTable(
  'ota_deployments',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id),
    firmwareReleaseId: uuid('firmware_release_id')
      .notNull()
      .references(() => firmwareReleases.id),
    status: text('status').notNull().default('requested'),
    terminal: boolean('terminal').notNull().default(false),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    requestedByUserId: uuid('requested_by_user_id'),
    requestedByEmail: text('requested_by_email'),
    awaitingConfirmationAt: timestamp('awaiting_confirmation_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByEmail: text('cancelled_by_email'),
    attemptCount: integer('attempt_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ota_deployments_live_device_uidx')
      .on(table.deviceId)
      .where(sql`${table.terminal} = false`),
    index('ota_deployments_device_idx').on(table.deviceId),
    index('ota_deployments_release_idx').on(table.firmwareReleaseId),
    index('ota_deployments_status_idx').on(table.status),
    index('ota_deployments_created_at_idx').on(desc(table.createdAt)),
    enumCheck('ota_deployments_status_chk', table.status, OTA_DEPLOYMENT_STATUSES),
  ],
);

export const otaAttempts = pgTable(
  'ota_attempts',
  {
    id: uuid('id').primaryKey(),
    deploymentId: uuid('deployment_id')
      .notNull()
      .references(() => otaDeployments.id),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id),
    firmwareReleaseId: uuid('firmware_release_id')
      .notNull()
      .references(() => firmwareReleases.id),
    attemptNumber: integer('attempt_number').notNull(),
    status: text('status').notNull().default('started'),
    terminal: boolean('terminal').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    httpDelivery: jsonb('http_delivery').$type<{ downloadId: null; servedAt: string | null } | null>(),
    deviceReport: jsonb('device_report').$type<{
      result: OtaDeviceReportResult;
      runningVersion: string | null;
      errorCode: string | null;
      errorMessage: string | null;
      reportedAt: string;
    } | null>(),
    error: jsonb('error').$type<{ code: string; message: string } | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ota_attempts_live_device_uidx')
      .on(table.deviceId)
      .where(sql`${table.terminal} = false`),
    uniqueIndex('ota_attempts_deployment_num_uidx').on(table.deploymentId, table.attemptNumber),
    enumCheck('ota_attempts_status_chk', table.status, OTA_ATTEMPT_STATUSES),
  ],
);

export type OtaDeploymentRow = typeof otaDeployments.$inferSelect;
export type NewOtaDeploymentRow = typeof otaDeployments.$inferInsert;
export type OtaAttemptRow = typeof otaAttempts.$inferSelect;
export type NewOtaAttemptRow = typeof otaAttempts.$inferInsert;
