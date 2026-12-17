import { PRODUCT_STATUSES } from '@aura/contracts';
import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    status: text('status').notNull().default('active'),
    matterVendorId: integer('matter_vendor_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('products_code_uidx').on(table.code),
    uniqueIndex('products_slug_uidx').on(table.slug),
    enumCheck('products_status_chk', table.status, PRODUCT_STATUSES),
    check(
      'products_matter_vendor_id_chk',
      sql`${table.matterVendorId} IS NULL OR (${table.matterVendorId} >= 1 AND ${table.matterVendorId} <= 65535)`,
    ),
  ],
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
