import type {
  CredentialProfile,
  HardwareVerificationLevel,
  ManufacturingArtifactRefDto,
  ManufacturingCredentialStatus,
  ManufacturingCustodyType,
  ManufacturingVerificationStepDto,
  VerificationLadderStatus,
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
import { devices } from '@/modules/devices/devices.schema';

export interface ManufacturingVerificationRecord {
  status: VerificationLadderStatus;
  method: string;
  detail?: string;
  checkedAt: string;
  steps: ManufacturingVerificationStepDto[];
}

export interface ManufacturingTargetRecord {
  agentId: string;
  targetId: string;
  connectionType: string;
  connectionLabel: string;
}

export interface ManufacturingAttestationRecord {
  kind: 'development' | 'none';
  reference: string;
}

export interface ManufacturingIdentitySnapshotRecord {
  macAddress: string | null;
  efuseId: string | null;
}

export interface ManufacturingErrorRecord {
  code: string;
  message: string;
}

export const matterManufacturingCredentials = pgTable(
  'matter_manufacturing_credentials',
  {
    id: uuid('id').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    provisioningJobId: uuid('provisioning_job_id').notNull(),
    provisioningAttemptId: uuid('provisioning_attempt_id').notNull(),
    provider: text('provider').notNull(),
    credentialProfile: text('credential_profile').$type<CredentialProfile>().notNull(),
    status: text('status').$type<ManufacturingCredentialStatus>().notNull(),
    current: boolean('current').notNull().default(true),
    toolVersion: text('tool_version'),
    vendorId: integer('vendor_id'),
    productId: integer('product_id'),
    deviceType: integer('device_type'),
    manufacturingPartitionLabel: text('manufacturing_partition_label'),
    credentialReference: text('credential_reference'),
    commissioningDataReference: text('commissioning_data_reference'),
    artifactReference: text('artifact_reference'),
    attestation: jsonb('attestation').$type<ManufacturingAttestationRecord | null>(),
    custody: text('custody').$type<ManufacturingCustodyType>().notNull().default('none'),
    verification: jsonb('verification').$type<ManufacturingVerificationRecord>().notNull(),
    hardwareVerification: text('hardware_verification')
      .$type<HardwareVerificationLevel>()
      .notNull(),
    toolchain: jsonb('toolchain').$type<Record<string, unknown> | null>(),
    target: jsonb('target').$type<ManufacturingTargetRecord | null>(),
    artifacts: jsonb('artifacts')
      .$type<ManufacturingArtifactRefDto[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    preWriteIdentity: jsonb('pre_write_identity').$type<ManufacturingIdentitySnapshotRecord | null>(),
    postWriteIdentity: jsonb('post_write_identity').$type<ManufacturingIdentitySnapshotRecord | null>(),
    error: jsonb('error').$type<ManufacturingErrorRecord | null>(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('matter_mfg_credentials_device_current_uidx')
      .on(table.deviceId)
      .where(sql`${table.current} = true`),
    index('matter_mfg_credentials_device_idx').on(table.deviceId),
    index('matter_mfg_credentials_job_idx').on(table.provisioningJobId),
    index('matter_mfg_credentials_status_idx').on(table.status),
    index('matter_mfg_credentials_hw_verif_idx').on(table.hardwareVerification),
    check(
      'matter_mfg_credentials_profile_chk',
      sql`${table.credentialProfile} IN ('mock', 'development', 'production')`,
    ),
    check(
      'matter_mfg_credentials_status_chk',
      sql`${table.status} IN ('recorded', 'failed')`,
    ),
    check(
      'matter_mfg_credentials_custody_chk',
      sql`${table.custody} IN ('agent-local', 'none')`,
    ),
    check(
      'matter_mfg_credentials_hw_verif_chk',
      sql`${table.hardwareVerification} IN ('mock_only', 'software_tested', 'hardware_tested', 'manufacturing_verified')`,
    ),
  ],
);

export type MatterManufacturingCredentialRow = typeof matterManufacturingCredentials.$inferSelect;
export type NewMatterManufacturingCredentialRow = typeof matterManufacturingCredentials.$inferInsert;
