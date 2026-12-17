import type {
  FirmwareReferenceDto,
  ProfileCommissioningConfigDto,
  ProfileEspMatterConfigDto,
  ProfileMatterConfigDto,
  ProfileToolingConfigDto,
} from '@aura/contracts';
import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { hardwareRevisions } from '@/modules/hardware-revisions/hardware-revisions.schema';
import { products } from '@/modules/products/products.schema';

export const manufacturingProfiles = pgTable(
  'manufacturing_profiles',
  {
    id: uuid('id').primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    hardwareRevisionId: uuid('hardware_revision_id')
      .notNull()
      .references(() => hardwareRevisions.id),
    name: text('name').notNull(),
    description: text('description'),
    provisioningProvider: text('provisioning_provider'),
    firmwareReference: jsonb('firmware_reference').$type<FirmwareReferenceDto | null>(),
    matter: jsonb('matter').$type<ProfileMatterConfigDto | null>(),
    tooling: jsonb('tooling').$type<ProfileToolingConfigDto | null>(),
    commissioning: jsonb('commissioning').$type<ProfileCommissioningConfigDto | null>(),
    espMatter: jsonb('esp_matter').$type<ProfileEspMatterConfigDto | null>(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('mfg_profiles_product_rev_name_uidx').on(table.productId, table.hardwareRevisionId, table.name),
    index('mfg_profiles_hw_rev_idx').on(table.hardwareRevisionId),
  ],
);

export type ManufacturingProfileRow = typeof manufacturingProfiles.$inferSelect;
export type NewManufacturingProfileRow = typeof manufacturingProfiles.$inferInsert;
