import { AUDIT_ACTOR_TYPES, AUDIT_RESULTS } from '@aura/contracts';
import { desc } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { enumCheck } from '@/infrastructure/database/helpers';

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey(),
    actorUserId: uuid('actor_user_id'),
    actorEmail: text('actor_email'),
    actorType: text('actor_type').notNull().default('user'),
    action: text('action').notNull(),
    result: text('result').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_created_at_idx').on(desc(table.createdAt)),
    index('audit_logs_actor_created_idx').on(table.actorUserId, desc(table.createdAt)),
    index('audit_logs_action_created_idx').on(table.action, desc(table.createdAt)),
    index('audit_logs_target_created_idx').on(table.targetType, table.targetId, desc(table.createdAt)),
    enumCheck('audit_logs_actor_type_chk', table.actorType, AUDIT_ACTOR_TYPES),
    enumCheck('audit_logs_result_chk', table.result, AUDIT_RESULTS),
  ],
);

export type AuditLogRow = typeof auditLogs.$inferSelect;
export type NewAuditLogRow = typeof auditLogs.$inferInsert;
