import {
  COMMISSIONING_STATUSES,
  DEVICE_STATUSES,
  PROVISIONING_STATUSES,
  type FirmwareReferenceDto,
} from '@aura/contracts';
import { sql } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { hardwareRevisions } from '@/modules/hardware-revisions/hardware-revisions.schema';
import { manufacturingBatches } from '@/modules/manufacturing-batches/manufacturing-batches.schema';
import { manufacturingProfiles } from '@/modules/manufacturing-profiles/manufacturing-profiles.schema';
import { products } from '@/modules/products/products.schema';

export const deviceSequences = pgTable('device_sequences', {
  productId: uuid('product_id')
    .primaryKey()
    .references(() => products.id),
  lastSequence: integer('last_sequence').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const devices = pgTable(
  'devices',
  {
    id: uuid('id').primaryKey(),
    publicDeviceId: text('public_device_id').notNull(),
    serialNumber: text('serial_number'),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    hardwareRevisionId: uuid('hardware_revision_id')
      .notNull()
      .references(() => hardwareRevisions.id),
    manufacturingProfileId: uuid('manufacturing_profile_id').references(() => manufacturingProfiles.id),
    manufacturingBatchId: uuid('manufacturing_batch_id').references(() => manufacturingBatches.id),
    status: text('status').notNull().default('registered'),
    provisioningStatus: text('provisioning_status').notNull().default('not_started'),
    commissioningStatus: text('commissioning_status').notNull().default('not_started'),
    macAddress: text('mac_address'),
    efuseId: text('efuse_id'),
    currentFirmware: jsonb('current_firmware').$type<FirmwareReferenceDto | null>(),
    currentFirmwareReleaseId: uuid('current_firmware_release_id'),
    manufacturingCredentialId: uuid('manufacturing_credential_id'),
    matterIdentityId: uuid('matter_identity_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('devices_public_device_id_uidx').on(table.publicDeviceId),
    uniqueIndex('devices_serial_number_uidx')
      .on(table.serialNumber)
      .where(sql`${table.serialNumber} IS NOT NULL`),
    uniqueIndex('devices_mac_address_uidx')
      .on(table.macAddress)
      .where(sql`${table.macAddress} IS NOT NULL`),
    uniqueIndex('devices_efuse_id_uidx')
      .on(table.efuseId)
      .where(sql`${table.efuseId} IS NOT NULL`),
    index('devices_product_id_idx').on(table.productId),
    index('devices_batch_id_idx').on(table.manufacturingBatchId),
    index('devices_status_idx').on(table.status),
    index('devices_current_fw_release_idx').on(table.currentFirmwareReleaseId),
    enumCheck('devices_status_chk', table.status, DEVICE_STATUSES),
    enumCheck('devices_provisioning_status_chk', table.provisioningStatus, PROVISIONING_STATUSES),
    enumCheck('devices_commissioning_status_chk', table.commissioningStatus, COMMISSIONING_STATUSES),
  ],
);

export type DeviceRow = typeof devices.$inferSelect;
export type NewDeviceRow = typeof devices.$inferInsert;
