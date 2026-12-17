import {
  ONBOARDING_ASSET_KINDS,
  ONBOARDING_ASSET_STATUSES,
  type OnboardingAssetKind,
  type OnboardingAssetStatus,
} from '@aura/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';
import { matterIdentities } from '@/modules/matterIdentities/matterIdentities.schema';

export interface OnboardingDecodedMetadataRecord {
  version?: number;
  vendorId?: number;
  productId?: number;
  customFlow?: number;
  discoveryCapabilities?: number;
  discriminator?: number;
  shortDiscriminator?: number;
}

export interface OnboardingValidationRecord {
  ok: boolean;
  checkedAt: string;
  detail?: string;
}

export const matterOnboardingAssets = pgTable(
  'matter_onboarding_assets',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    matterIdentityId: uuid('matter_identity_id').references(() => matterIdentities.id, {
      onDelete: 'restrict',
    }),
    assetKind: text('asset_kind').$type<OnboardingAssetKind>().notNull(),
    status: text('status').$type<OnboardingAssetStatus>().notNull(),
    isTestFixture: boolean('is_test_fixture').notNull().default(false),
    payload: text('payload'),
    formattedManualCode: text('formatted_manual_code'),
    decodedMetadata: jsonb('decoded_metadata').$type<OnboardingDecodedMetadataRecord | null>(),
    blockReason: text('block_reason'),
    validation: jsonb('validation').$type<OnboardingValidationRecord | null>(),
    generatedAt: timestamp('generated_at', { withTimezone: true }),
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('matter_onboarding_active_uidx')
      .on(table.deviceId, table.assetKind)
      .where(sql`${table.status} IN ('generated', 'validated')`),
    index('matter_onboarding_device_idx').on(table.deviceId),
    index('matter_onboarding_identity_idx').on(table.matterIdentityId),
    enumCheck('matter_onboarding_kind_chk', table.assetKind, ONBOARDING_ASSET_KINDS),
    enumCheck('matter_onboarding_status_chk', table.status, ONBOARDING_ASSET_STATUSES),
  ],
);

export type MatterOnboardingAssetRow = typeof matterOnboardingAssets.$inferSelect;
export type NewMatterOnboardingAssetRow = typeof matterOnboardingAssets.$inferInsert;
