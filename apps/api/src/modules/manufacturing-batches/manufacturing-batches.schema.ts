import { BATCH_STATUSES, type FirmwareReferenceDto } from '@aura/contracts';
import { desc } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { hardwareRevisions } from '@/modules/hardware-revisions/hardware-revisions.schema';
import { manufacturingProfiles } from '@/modules/manufacturing-profiles/manufacturing-profiles.schema';
import { products } from '@/modules/products/products.schema';

export const manufacturingBatches = pgTable(
  'manufacturing_batches',
  {
    id: uuid('id').primaryKey(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    notes: text('notes'),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    hardwareRevisionId: uuid('hardware_revision_id')
      .notNull()
      .references(() => hardwareRevisions.id),
    manufacturingProfileId: uuid('manufacturing_profile_id').references(() => manufacturingProfiles.id),
    firmwareReference: jsonb('firmware_reference').$type<FirmwareReferenceDto | null>(),
    status: text('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('mfg_batches_code_uidx').on(table.code),
    index('mfg_batches_created_at_idx').on(desc(table.createdAt)),
    index('mfg_batches_product_created_idx').on(table.productId, desc(table.createdAt)),
    enumCheck('mfg_batches_status_chk', table.status, BATCH_STATUSES),
  ],
);

export type ManufacturingBatchRow = typeof manufacturingBatches.$inferSelect;
export type NewManufacturingBatchRow = typeof manufacturingBatches.$inferInsert;
