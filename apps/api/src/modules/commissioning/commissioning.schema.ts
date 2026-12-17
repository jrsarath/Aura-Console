import {
  COMMISSIONING_EVIDENCE_SOURCE_TYPES,
  COMMISSIONING_SESSION_STATUSES,
  type CommissioningEvidenceSourceType,
  type CommissioningSessionStatus,
} from '@aura/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { matterIdentities } from '@/modules/matterIdentities/matterIdentities.schema';

export const matterFabrics = pgTable(
  'matter_fabrics',
  {
    id: uuid('id').primaryKey(),
    controllerId: text('controller_id').notNull(),
    externalReference: text('external_reference').notNull(),
    label: text('label'),
    firstObservedAt: timestamp('first_observed_at', { withTimezone: true }).notNull().defaultNow(),
    lastObservedAt: timestamp('last_observed_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('matter_fabrics_controller_ref_uidx').on(
      table.controllerId,
      table.externalReference,
    ),
  ],
);

export const commissioningSessions = pgTable(
  'commissioning_sessions',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    matterIdentityId: uuid('matter_identity_id')
      .notNull()
      .references(() => matterIdentities.id, { onDelete: 'restrict' }),
    controllerId: text('controller_id').notNull(),
    status: text('status').$type<CommissioningSessionStatus>().notNull().default('requested'),
    terminal: boolean('terminal').notNull().default(false),
    sourceType: text('source_type')
      .$type<CommissioningEvidenceSourceType>()
      .notNull()
      .default('operator_recorded'),
    fabricId: uuid('fabric_id').references(() => matterFabrics.id, { onDelete: 'restrict' }),
    fabricReference: text('fabric_reference'),
    nodeReference: text('node_reference'),
    attemptCount: integer('attempt_count').notNull().default(0),
    requestedByEmail: text('requested_by_email'),
    reconciledByEmail: text('reconciled_by_email'),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    reconciliationNotes: text('reconciliation_notes'),
    lastError: jsonb('last_error').$type<{ code: string; message: string } | null>(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commissioning_sessions_device_live_uidx')
      .on(table.deviceId)
      .where(sql`${table.terminal} = false`),
    index('commissioning_sessions_device_idx').on(table.deviceId),
    index('commissioning_sessions_status_idx').on(table.status),
    enumCheck('commissioning_sessions_status_chk', table.status, COMMISSIONING_SESSION_STATUSES),
    enumCheck(
      'commissioning_sessions_source_type_chk',
      table.sourceType,
      COMMISSIONING_EVIDENCE_SOURCE_TYPES,
    ),
  ],
);

export const commissioningAttempts = pgTable(
  'commissioning_attempts',
  {
    id: uuid('id').primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => commissioningSessions.id, { onDelete: 'restrict' }),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    attemptNumber: integer('attempt_number').notNull(),
    status: text('status')
      .$type<'started' | 'succeeded' | 'failed' | 'outcome_unknown' | 'cancelled'>()
      .notNull()
      .default('started'),
    sourceType: text('source_type')
      .$type<CommissioningEvidenceSourceType>()
      .notNull()
      .default('operator_recorded'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    recordedByEmail: text('recorded_by_email'),
    notes: text('notes'),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commissioning_attempts_session_num_uidx').on(table.sessionId, table.attemptNumber),
    index('commissioning_attempts_session_idx').on(table.sessionId),
  ],
);

export type MatterFabricRow = typeof matterFabrics.$inferSelect;
export type CommissioningSessionRow = typeof commissioningSessions.$inferSelect;
export type NewCommissioningSessionRow = typeof commissioningSessions.$inferInsert;
export type CommissioningAttemptRow = typeof commissioningAttempts.$inferSelect;
export type NewCommissioningAttemptRow = typeof commissioningAttempts.$inferInsert;
