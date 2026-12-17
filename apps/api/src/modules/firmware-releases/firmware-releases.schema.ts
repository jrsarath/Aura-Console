import { FIRMWARE_CHANNELS, FIRMWARE_RELEASE_STATUSES } from '@aura/contracts';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { firmwareArtifacts } from '@/modules/firmware-artifacts/firmware-artifacts.schema';
import { products } from '@/modules/products/products.schema';

export const firmwareReleases = pgTable(
  'firmware_releases',
  {
    id: uuid('id').primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    version: text('version').notNull(),
    name: text('name').notNull(),
    channel: text('channel').notNull().default('stable'),
    status: text('status').notNull().default('draft'),
    artifactId: uuid('artifact_id')
      .notNull()
      .references(() => firmwareArtifacts.id),
    hardwareRevisionIds: uuid('hardware_revision_ids').array().notNull(),
    releaseNotes: text('release_notes'),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('firmware_releases_prod_ver_chan_uidx').on(table.productId, table.version, table.channel),
    index('firmware_releases_product_idx').on(table.productId),
    index('firmware_releases_status_idx').on(table.status),
    index('firmware_releases_channel_idx').on(table.channel),
    index('firmware_releases_artifact_idx').on(table.artifactId),
    enumCheck('firmware_releases_channel_chk', table.channel, FIRMWARE_CHANNELS),
    enumCheck('firmware_releases_status_chk', table.status, FIRMWARE_RELEASE_STATUSES),
  ],
);

export type FirmwareReleaseRow = typeof firmwareReleases.$inferSelect;
export type NewFirmwareReleaseRow = typeof firmwareReleases.$inferInsert;
