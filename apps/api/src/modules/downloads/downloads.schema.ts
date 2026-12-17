import { DOWNLOAD_STATUSES } from '@aura/contracts';
import { desc } from 'drizzle-orm';
import { bigint, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';

export const downloads = pgTable(
  'downloads',
  {
    id: uuid('id').primaryKey(),
    device: text('device').notNull(),
    hardwareRevision: text('hardware_revision'),
    filename: text('filename').notNull(),
    version: text('version'),
    clientIp: text('client_ip'),
    userAgent: text('user_agent'),
    headers: jsonb('headers').$type<Record<string, string> | null>(),
    size: bigint('size', { mode: 'number' }),
    durationMs: integer('duration_ms'),
    status: text('status').notNull(),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('downloads_device_idx').on(table.device),
    index('downloads_created_at_idx').on(desc(table.createdAt)),
    index('downloads_device_hw_created_idx').on(table.device, table.hardwareRevision, desc(table.createdAt)),
    enumCheck('downloads_status_chk', table.status, DOWNLOAD_STATUSES),
  ],
);

export type DownloadRow = typeof downloads.$inferSelect;
export type NewDownloadRow = typeof downloads.$inferInsert;
