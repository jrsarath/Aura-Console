import type { CommissioningSessionStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, type SQL } from 'drizzle-orm';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import {
  commissioningAttempts,
  commissioningSessions,
  matterFabrics,
  type CommissioningAttemptRow,
  type CommissioningSessionRow,
  type MatterFabricRow,
  type NewCommissioningAttemptRow,
  type NewCommissioningSessionRow,
} from './commissioning.schema';

@Injectable()
export class CommissioningRepository {
  constructor(private readonly database: DatabaseService) {}

  async listFabrics(): Promise<MatterFabricRow[]> {
    return this.database.db
      .select()
      .from(matterFabrics)
      .orderBy(desc(matterFabrics.lastObservedAt));
  }

  async upsertFabric(
    controllerId: string,
    externalReference: string,
    tx: AuraTransaction,
  ): Promise<MatterFabricRow> {
    const now = new Date();
    const [row] = await tx
      .insert(matterFabrics)
      .values({
        id: generateUuidV7(),
        controllerId,
        externalReference,
        label: null,
        firstObservedAt: now,
        lastObservedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [matterFabrics.controllerId, matterFabrics.externalReference],
        set: { lastObservedAt: now, updatedAt: now },
      })
      .returning();
    return row!;
  }

  async findSessionById(id: string, tx?: AuraTransaction): Promise<CommissioningSessionRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(commissioningSessions)
      .where(eq(commissioningSessions.id, id))
      .limit(1);
    return row ?? null;
  }

  async findSessionByIdForUpdate(
    id: string,
    tx: AuraTransaction,
  ): Promise<CommissioningSessionRow | null> {
    const [row] = await tx
      .select()
      .from(commissioningSessions)
      .where(eq(commissioningSessions.id, id))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async findLiveSessionByDeviceId(
    deviceId: string,
    tx?: AuraTransaction,
  ): Promise<CommissioningSessionRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(commissioningSessions)
      .where(
        and(
          eq(commissioningSessions.deviceId, deviceId),
          eq(commissioningSessions.terminal, false),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async listSessions(filter: {
    deviceId?: string;
    status?: CommissioningSessionStatus;
  }): Promise<CommissioningSessionRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceId) conditions.push(eq(commissioningSessions.deviceId, filter.deviceId));
    if (filter.status) conditions.push(eq(commissioningSessions.status, filter.status));

    return this.database.db
      .select()
      .from(commissioningSessions)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(commissioningSessions.createdAt));
  }

  async createSession(
    row: NewCommissioningSessionRow,
    tx?: AuraTransaction,
  ): Promise<CommissioningSessionRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(commissioningSessions).values(row).returning();
    return inserted!;
  }

  async updateSession(
    id: string,
    patch: Partial<Omit<CommissioningSessionRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<CommissioningSessionRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(commissioningSessions)
      .set(patch)
      .where(eq(commissioningSessions.id, id))
      .returning();
    return updated ?? null;
  }

  async createAttempt(
    row: NewCommissioningAttemptRow,
    tx?: AuraTransaction,
  ): Promise<CommissioningAttemptRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(commissioningAttempts).values(row).returning();
    return inserted!;
  }

  async findLatestAttemptBySessionId(
    sessionId: string,
    tx?: AuraTransaction,
  ): Promise<CommissioningAttemptRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(commissioningAttempts)
      .where(eq(commissioningAttempts.sessionId, sessionId))
      .orderBy(desc(commissioningAttempts.attemptNumber))
      .limit(1);
    return row ?? null;
  }

  async updateAttempt(
    id: string,
    patch: Partial<Omit<CommissioningAttemptRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<CommissioningAttemptRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(commissioningAttempts)
      .set(patch)
      .where(eq(commissioningAttempts.id, id))
      .returning();
    return updated ?? null;
  }

  async listAttemptsBySessionId(sessionId: string): Promise<CommissioningAttemptRow[]> {
    return this.database.db
      .select()
      .from(commissioningAttempts)
      .where(eq(commissioningAttempts.sessionId, sessionId))
      .orderBy(asc(commissioningAttempts.attemptNumber));
  }
}
