import { sql } from 'drizzle-orm';
import { bigint, boolean, check, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { products } from '@/modules/products/products.schema';

export const hardwareRevisions = pgTable(
  'hardware_revisions',
  {
    id: uuid('id').primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    chip: text('chip'),
    flashSize: bigint('flash_size', { mode: 'number' }),
    partitionScheme: text('partition_scheme'),
    espIdfVersion: text('esp_idf_version'),
    espMatterVersion: text('esp_matter_version'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('hardware_revisions_product_code_uidx').on(table.productId, table.code),
    check(
      'hardware_revisions_flash_size_chk',
      sql`${table.flashSize} IS NULL OR (${table.flashSize} >= 1 AND ${table.flashSize} <= 1073741824)`,
    ),
  ],
);

export type HardwareRevisionRow = typeof hardwareRevisions.$inferSelect;
export type NewHardwareRevisionRow = typeof hardwareRevisions.$inferInsert;
