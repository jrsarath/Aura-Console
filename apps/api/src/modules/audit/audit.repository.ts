import type { AuditResult } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, ilike, lt, lte, or, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { auditLogs, type AuditLogRow, type NewAuditLogRow } from './audit.schema';

export interface AuditListFilter {
  actor?: string;
  action?: string;
  result?: AuditResult;
  targetType?: string;
  targetId?: string;
  from?: Date;
  to?: Date;
  cursor?: PaginationCursor;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly database: DatabaseService) {}

  async create(row: NewAuditLogRow, tx?: AuraTransaction): Promise<void> {
    const executor = tx ?? this.database.db;
    await executor.insert(auditLogs).values(row);
  }

  private buildConditions(filter: AuditListFilter): SQL[] {
    const conditions: SQL[] = [];
    if (filter.actor) {
      conditions.push(ilike(auditLogs.actorEmail, `%${filter.actor}%`));
    }
    if (filter.action) {
      conditions.push(eq(auditLogs.action, filter.action));
    }
    if (filter.result) {
      conditions.push(eq(auditLogs.result, filter.result));
    }
    if (filter.targetType) {
      conditions.push(eq(auditLogs.targetType, filter.targetType));
    }
    if (filter.targetId) {
      conditions.push(eq(auditLogs.targetId, filter.targetId));
    }
    if (filter.from) {
      conditions.push(gte(auditLogs.createdAt, filter.from));
    }
    if (filter.to) {
      conditions.push(lte(auditLogs.createdAt, filter.to));
    }
    if (filter.cursor) {
      const cond = or(
        lt(auditLogs.createdAt, filter.cursor.createdAt),
        and(eq(auditLogs.createdAt, filter.cursor.createdAt), lt(auditLogs.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }
    return conditions;
  }

  async list(filter: AuditListFilter, limit: number): Promise<AuditLogRow[]> {
    const conditions = this.buildConditions(filter);
    return this.database.db
      .select()
      .from(auditLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(limit);
  }
}
