import type { FirmwareArtifactBuildDto } from '@aura/contracts';
import { desc } from 'drizzle-orm';
import { bigint, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const firmwareArtifacts = pgTable(
  'firmware_artifacts',
  {
    id: uuid('id').primaryKey(),
    filename: text('filename').notNull(),
    storageKey: text('storage_key').notNull(),
    sha256: text('sha256').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    deviceTarget: text('device_target').notNull(),
    hardwareTarget: text('hardware_target'),
    build: jsonb('build').$type<FirmwareArtifactBuildDto | null>(),
    source: text('source').notNull().default('import'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('firmware_artifacts_sha256_uidx').on(table.sha256),
    uniqueIndex('firmware_artifacts_storage_key_uidx').on(table.storageKey),
    index('firmware_artifacts_created_at_idx').on(desc(table.createdAt)),
    index('firmware_artifacts_device_created_idx').on(table.deviceTarget, desc(table.createdAt)),
  ],
);

export type FirmwareArtifactRow = typeof firmwareArtifacts.$inferSelect;
export type NewFirmwareArtifactRow = typeof firmwareArtifacts.$inferInsert;
