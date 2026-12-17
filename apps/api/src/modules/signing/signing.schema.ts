import { desc } from 'drizzle-orm';
import { bigint, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const signatures = pgTable(
  'signatures',
  {
    id: uuid('id').primaryKey(),
    firmwareId: text('firmware_id').notNull(),
    relativePath: text('relative_path').notNull(),
    algorithm: text('algorithm').notNull().default('ecdsa-p256-sha256'),
    keyFingerprint: text('key_fingerprint').notNull(),
    signatureB64: text('signature_b64').notNull(),
    artifactSha256: text('artifact_sha256').notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    signedByUserId: uuid('signed_by_user_id'),
    signedByEmail: text('signed_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('signatures_firmware_key_uidx').on(table.firmwareId, table.keyFingerprint),
    index('signatures_created_at_idx').on(desc(table.createdAt)),
  ],
);

export type SignatureRow = typeof signatures.$inferSelect;
export type NewSignatureRow = typeof signatures.$inferInsert;
