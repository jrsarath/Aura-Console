import {
  PROVISIONING_ATTEMPT_STATUSES,
  PROVISIONING_JOB_STATUSES,
  type ProvisioningAttemptStatus,
  type ProvisioningJobStatus,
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
import { firmwareReleases } from '@/modules/firmware-releases/firmware-releases.schema';
import { manufacturingBatches } from '@/modules/manufacturing-batches/manufacturing-batches.schema';
import { manufacturingProfiles } from '@/modules/manufacturing-profiles/manufacturing-profiles.schema';

export interface ProvisioningJobErrorRecord {
  code: string;
  message: string;
}

export interface ProvisioningAttemptErrorRecord {
  code: string;
  message: string;
  diagnostics?: string;
}

export const provisioningJobs = pgTable(
  'provisioning_jobs',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    manufacturingProfileId: uuid('manufacturing_profile_id')
      .notNull()
      .references(() => manufacturingProfiles.id, { onDelete: 'restrict' }),
    manufacturingBatchId: uuid('manufacturing_batch_id').references(() => manufacturingBatches.id, {
      onDelete: 'restrict',
    }),
    firmwareReleaseId: uuid('firmware_release_id').references(() => firmwareReleases.id, {
      onDelete: 'restrict',
    }),
    providerId: text('provider_id'),
    status: text('status').$type<ProvisioningJobStatus>().notNull().default('requested'),
    terminal: boolean('terminal').notNull().default(false),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    requestedByUserId: uuid('requested_by_user_id'),
    requestedByEmail: text('requested_by_email'),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    claimedByAgentId: text('claimed_by_agent_id'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByEmail: text('cancelled_by_email'),
    attemptCount: integer('attempt_count').notNull().default(0),
    lastError: jsonb('last_error').$type<ProvisioningJobErrorRecord | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provisioning_jobs_device_active_uidx')
      .on(table.deviceId)
      .where(sql`${table.terminal} = false`),
    index('provisioning_jobs_device_idx').on(table.deviceId),
    index('provisioning_jobs_status_idx').on(table.status),
    index('provisioning_jobs_agent_idx').on(table.claimedByAgentId),
    enumCheck('provisioning_jobs_status_chk', table.status, PROVISIONING_JOB_STATUSES),
  ],
);

export const provisioningAttempts = pgTable(
  'provisioning_attempts',
  {
    id: uuid('id').primaryKey(),
    provisioningJobId: uuid('provisioning_job_id')
      .notNull()
      .references(() => provisioningJobs.id, { onDelete: 'restrict' }),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    attemptNumber: integer('attempt_number').notNull(),
    status: text('status').$type<ProvisioningAttemptStatus>().notNull().default('started'),
    terminal: boolean('terminal').notNull().default(false),
    agentId: text('agent_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    result: jsonb('result').$type<Record<string, unknown> | null>(),
    error: jsonb('error').$type<ProvisioningAttemptErrorRecord | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provisioning_attempts_device_active_uidx')
      .on(table.deviceId)
      .where(sql`${table.terminal} = false`),
    uniqueIndex('provisioning_attempts_job_number_uidx').on(
      table.provisioningJobId,
      table.attemptNumber,
    ),
    index('provisioning_attempts_job_idx').on(table.provisioningJobId),
    enumCheck('provisioning_attempts_status_chk', table.status, PROVISIONING_ATTEMPT_STATUSES),
  ],
);

export type ProvisioningJobRow = typeof provisioningJobs.$inferSelect;
export type NewProvisioningJobRow = typeof provisioningJobs.$inferInsert;
export type ProvisioningAttemptRow = typeof provisioningAttempts.$inferSelect;
export type NewProvisioningAttemptRow = typeof provisioningAttempts.$inferInsert;
