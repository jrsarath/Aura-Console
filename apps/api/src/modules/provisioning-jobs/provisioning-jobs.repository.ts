import type { ProvisioningJobStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  provisioningAttempts,
  provisioningJobs,
  type NewProvisioningAttemptRow,
  type NewProvisioningJobRow,
  type ProvisioningAttemptRow,
  type ProvisioningJobRow,
} from './provisioning-jobs.schema';

export interface ListProvisioningJobsFilter {
  deviceId?: string;
  status?: ProvisioningJobStatus;
  providerId?: string;
  agentId?: string;
  cursor?: PaginationCursor;
}

@Injectable()
export class ProvisioningJobsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string, tx?: AuraTransaction): Promise<ProvisioningJobRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(provisioningJobs)
      .where(eq(provisioningJobs.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByIdForUpdate(id: string, tx: AuraTransaction): Promise<ProvisioningJobRow | null> {
    const [row] = await tx
      .select()
      .from(provisioningJobs)
      .where(eq(provisioningJobs.id, id))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async list(filter: ListProvisioningJobsFilter, limit: number): Promise<ProvisioningJobRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceId) {
      conditions.push(eq(provisioningJobs.deviceId, filter.deviceId));
    }
    if (filter.status) {
      conditions.push(eq(provisioningJobs.status, filter.status));
    }
    if (filter.providerId) {
      conditions.push(eq(provisioningJobs.providerId, filter.providerId));
    }
    if (filter.agentId) {
      conditions.push(eq(provisioningJobs.claimedByAgentId, filter.agentId));
    }
    if (filter.cursor) {
      const cursorCond = or(
        lt(provisioningJobs.createdAt, filter.cursor.createdAt),
        and(
          eq(provisioningJobs.createdAt, filter.cursor.createdAt),
          lt(provisioningJobs.id, filter.cursor.id),
        ),
      );
      if (cursorCond) {
        conditions.push(cursorCond);
      }
    }

    return this.database.db
      .select()
      .from(provisioningJobs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(provisioningJobs.createdAt), desc(provisioningJobs.id))
      .limit(limit);
  }

  async create(row: NewProvisioningJobRow, tx?: AuraTransaction): Promise<ProvisioningJobRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(provisioningJobs).values(row).returning();
    return inserted!;
  }

  async update(
    id: string,
    patch: Partial<Omit<ProvisioningJobRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<ProvisioningJobRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(provisioningJobs)
      .set(patch)
      .where(eq(provisioningJobs.id, id))
      .returning();
    return updated ?? null;
  }

  /**
   * Atomically claim the oldest `requested` job using PostgreSQL `FOR UPDATE SKIP LOCKED`.
   */
  async claimNextRequested(
    agentId: string,
    providerId: string | undefined,
    tx: AuraTransaction,
  ): Promise<ProvisioningJobRow | null> {
    const conditions: SQL[] = [eq(provisioningJobs.status, 'requested')];
    if (providerId) {
      conditions.push(
        or(eq(provisioningJobs.providerId, providerId), sql`${provisioningJobs.providerId} IS NULL`)!,
      );
    }

    const [candidate] = await tx
      .select()
      .from(provisioningJobs)
      .where(and(...conditions))
      .orderBy(asc(provisioningJobs.requestedAt), asc(provisioningJobs.id))
      .for('update', { skipLocked: true })
      .limit(1);

    if (!candidate) {
      return null;
    }

    const now = new Date();
    const [claimed] = await tx
      .update(provisioningJobs)
      .set({
        status: 'claimed',
        claimedAt: now,
        claimedByAgentId: agentId,
        updatedAt: now,
      })
      .where(eq(provisioningJobs.id, candidate.id))
      .returning();

    return claimed ?? null;
  }

  async createAttempt(
    row: NewProvisioningAttemptRow,
    tx?: AuraTransaction,
  ): Promise<ProvisioningAttemptRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(provisioningAttempts).values(row).returning();
    return inserted!;
  }

  async findActiveAttemptByJobId(
    jobId: string,
    tx?: AuraTransaction,
  ): Promise<ProvisioningAttemptRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(provisioningAttempts)
      .where(
        and(
          eq(provisioningAttempts.provisioningJobId, jobId),
          eq(provisioningAttempts.terminal, false),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async updateAttempt(
    id: string,
    patch: Partial<Omit<ProvisioningAttemptRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<ProvisioningAttemptRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(provisioningAttempts)
      .set(patch)
      .where(eq(provisioningAttempts.id, id))
      .returning();
    return updated ?? null;
  }

  async listAttemptsByJobId(jobId: string): Promise<ProvisioningAttemptRow[]> {
    return this.database.db
      .select()
      .from(provisioningAttempts)
      .where(eq(provisioningAttempts.provisioningJobId, jobId))
      .orderBy(asc(provisioningAttempts.attemptNumber));
  }
}
