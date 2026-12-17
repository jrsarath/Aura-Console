import type { AgentCredentialStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  agentCredentials,
  type AgentCredentialRow,
  type NewAgentCredentialRow,
} from './agent-credentials.schema';

@Injectable()
export class AgentCredentialsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<AgentCredentialRow | null> {
    const rows = await this.database.db
      .select()
      .from(agentCredentials)
      .where(eq(agentCredentials.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findByAgentId(agentId: string): Promise<AgentCredentialRow | null> {
    const rows = await this.database.db
      .select()
      .from(agentCredentials)
      .where(eq(agentCredentials.agentId, agentId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findByTokenHash(tokenHash: string): Promise<AgentCredentialRow | null> {
    const rows = await this.database.db
      .select()
      .from(agentCredentials)
      .where(eq(agentCredentials.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: { status?: AgentCredentialStatus; cursor?: PaginationCursor },
    limit: number,
  ): Promise<AgentCredentialRow[]> {
    const conditions: SQL[] = [];
    if (filter.status) {
      conditions.push(eq(agentCredentials.status, filter.status));
    }
    if (filter.cursor) {
      const cond = or(
        lt(agentCredentials.createdAt, filter.cursor.createdAt),
        and(eq(agentCredentials.createdAt, filter.cursor.createdAt), lt(agentCredentials.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(agentCredentials)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(agentCredentials.createdAt), desc(agentCredentials.id))
      .limit(limit);
  }

  async create(row: NewAgentCredentialRow): Promise<AgentCredentialRow> {
    const [created] = await this.database.db.insert(agentCredentials).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewAgentCredentialRow>): Promise<AgentCredentialRow> {
    const [updated] = await this.database.db
      .update(agentCredentials)
      .set(patch)
      .where(eq(agentCredentials.id, id))
      .returning();
    return updated!;
  }
}
