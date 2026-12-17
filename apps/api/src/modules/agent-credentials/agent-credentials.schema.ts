import { AGENT_CREDENTIAL_STATUSES } from '@aura/contracts';
import { desc } from 'drizzle-orm';
import { char, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';

export const agentCredentials = pgTable(
  'agent_credentials',
  {
    id: uuid('id').primaryKey(),
    agentId: text('agent_id').notNull(),
    name: text('name').notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull(),
    status: text('status').notNull().default('active'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    lastRotatedAt: timestamp('last_rotated_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedByEmail: text('revoked_by_email'),
    createdByEmail: text('created_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('agent_credentials_agent_id_uidx').on(table.agentId),
    uniqueIndex('agent_credentials_token_hash_uidx').on(table.tokenHash),
    index('agent_credentials_status_created_idx').on(table.status, desc(table.createdAt)),
    index('agent_credentials_expires_at_idx').on(table.expiresAt),
    enumCheck('agent_credentials_status_chk', table.status, AGENT_CREDENTIAL_STATUSES),
  ],
);

export type AgentCredentialRow = typeof agentCredentials.$inferSelect;
export type NewAgentCredentialRow = typeof agentCredentials.$inferInsert;
