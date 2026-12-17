import {
  MATTER_CREDENTIAL_KINDS,
  MATTER_IDENTITY_REGISTERED_BY,
  MATTER_IDENTITY_STATUSES,
  MATTER_IDENTITY_TYPES,
  MATTER_IDENTITY_VERIFICATION_STATUSES,
  type CredentialProfile,
  type MatterCredentialKind,
  type MatterIdentityRegisteredBy,
  type MatterIdentityStatus,
  type MatterIdentityType,
  type MatterIdentityVerificationStatus,
} from '@aura/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';

export interface MatterIdentityMetadataRecord {
  vendorId: number | null;
  productId: number | null;
  deviceType: number | null;
  serialNumber: string | null;
}

export interface MatterHardwareBindingRecord {
  macAddress: string | null;
  efuseId: string | null;
}

export interface MatterAttestationRecord {
  issuerReference: string | null;
  chainVerified: boolean;
  detail?: string;
}

export interface MatterVerificationRecord {
  status: MatterIdentityVerificationStatus;
  chainVerified: boolean;
  checkedAt: string;
  steps: Array<{ step: string; ok: boolean; detail?: string }>;
}

export interface MatterLastErrorRecord {
  code: string;
  message: string;
}

export const matterIdentities = pgTable(
  'matter_identities',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    status: text('status').$type<MatterIdentityStatus>().notNull().default('registered'),
    identityType: text('identity_type')
      .$type<MatterIdentityType>()
      .notNull()
      .default('device_attestation'),
    current: boolean('current').notNull().default(true),
    supersedesId: uuid('supersedes_id'),
    provider: text('provider').$type<CredentialProfile | null>(),
    credentialProfile: text('credential_profile').$type<CredentialProfile | null>(),
    credentialKind: text('credential_kind')
      .$type<MatterCredentialKind>()
      .notNull()
      .default('none'),
    credentialReference: text('credential_reference'),
    credentialVersion: integer('credential_version').notNull().default(0),
    certificateSerial: text('certificate_serial'),
    verificationStatus: text('verification_status')
      .$type<MatterIdentityVerificationStatus>()
      .notNull()
      .default('not_verified'),
    registeredBy: text('registered_by')
      .$type<MatterIdentityRegisteredBy>()
      .notNull()
      .default('operator'),
    matter: jsonb('matter').$type<MatterIdentityMetadataRecord>().notNull(),
    hardwareBinding: jsonb('hardware_binding').$type<MatterHardwareBindingRecord>().notNull(),
    attestation: jsonb('attestation').$type<MatterAttestationRecord | null>(),
    verification: jsonb('verification').$type<MatterVerificationRecord | null>(),
    lastError: jsonb('last_error').$type<MatterLastErrorRecord | null>(),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('matter_identities_device_current_uidx')
      .on(table.deviceId)
      .where(sql`${table.current} = true`),
    uniqueIndex('matter_identities_cert_serial_uidx')
      .on(table.certificateSerial)
      .where(sql`${table.certificateSerial} IS NOT NULL`),
    index('matter_identities_device_idx').on(table.deviceId),
    index('matter_identities_status_idx').on(table.status),
    enumCheck('matter_identities_status_chk', table.status, MATTER_IDENTITY_STATUSES),
    enumCheck('matter_identities_type_chk', table.identityType, MATTER_IDENTITY_TYPES),
    enumCheck('matter_identities_cred_kind_chk', table.credentialKind, MATTER_CREDENTIAL_KINDS),
    enumCheck(
      'matter_identities_verif_status_chk',
      table.verificationStatus,
      MATTER_IDENTITY_VERIFICATION_STATUSES,
    ),
    enumCheck(
      'matter_identities_registered_by_chk',
      table.registeredBy,
      MATTER_IDENTITY_REGISTERED_BY,
    ),
    check(
      'matter_identities_provider_chk',
      sql`${table.provider} IS NULL OR ${table.provider} IN ('mock', 'development', 'production')`,
    ),
  ],
);

export type MatterIdentityRow = typeof matterIdentities.$inferSelect;
export type NewMatterIdentityRow = typeof matterIdentities.$inferInsert;
