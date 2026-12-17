import { LABEL_TEMPLATE_STATUSES, type LabelTemplateStatus } from '@aura/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';

export const labelTemplates = pgTable(
  'label_templates',
  {
    id: uuid('id').primaryKey(),
    templateId: text('template_id').notNull(),
    version: integer('version').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status').$type<LabelTemplateStatus>().notNull().default('draft'),
    widthMm: real('width_mm').notNull(),
    heightMm: real('height_mm').notNull(),
    svgContent: text('svg_content').notNull(),
    variablesUsed: jsonb('variables_used')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdByEmail: text('created_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('label_templates_id_version_uidx').on(table.templateId, table.version),
    index('label_templates_template_id_idx').on(table.templateId),
    index('label_templates_status_idx').on(table.status),
    enumCheck('label_templates_status_chk', table.status, LABEL_TEMPLATE_STATUSES),
  ],
);

export const labelPrintJobs = pgTable(
  'label_print_jobs',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    templateRecordId: uuid('template_record_id')
      .notNull()
      .references(() => labelTemplates.id, { onDelete: 'restrict' }),
    templateId: text('template_id').notNull(),
    templateVersion: integer('template_version').notNull(),
    batchGroupId: uuid('batch_group_id'),
    isTestFixture: boolean('is_test_fixture').notNull().default(false),
    watermarkApplied: boolean('watermark_applied').notNull().default(false),
    artifactContent: text('artifact_content').notNull(),
    artifactSha256: text('artifact_sha256').notNull(),
    artifactSizeBytes: integer('artifact_size_bytes').notNull(),
    requestedByEmail: text('requested_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('label_print_jobs_device_idx').on(table.deviceId),
    index('label_print_jobs_batch_idx').on(table.batchGroupId),
    index('label_print_jobs_created_idx').on(table.createdAt),
  ],
);

export type LabelTemplateRow = typeof labelTemplates.$inferSelect;
export type NewLabelTemplateRow = typeof labelTemplates.$inferInsert;
export type LabelPrintJobRow = typeof labelPrintJobs.$inferSelect;
export type NewLabelPrintJobRow = typeof labelPrintJobs.$inferInsert;
