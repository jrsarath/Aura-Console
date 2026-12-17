import type { MatterIdentityStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  matterIdentities,
  type MatterIdentityRow,
  type NewMatterIdentityRow,
} from './matterIdentities.schema';

export interface ListMatterIdentitiesFilter {
  deviceId?: string;
  status?: MatterIdentityStatus;
  cursor?: PaginationCursor;
}

@Injectable()
export class MatterIdentitiesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string, tx?: AuraTransaction): Promise<MatterIdentityRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(matterIdentities)
      .where(eq(matterIdentities.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByIdForUpdate(id: string, tx: AuraTransaction): Promise<MatterIdentityRow | null> {
    const [row] = await tx
      .select()
      .from(matterIdentities)
      .where(eq(matterIdentities.id, id))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async findCurrentByDeviceId(
    deviceId: string,
    tx?: AuraTransaction,
  ): Promise<MatterIdentityRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(matterIdentities)
      .where(and(eq(matterIdentities.deviceId, deviceId), eq(matterIdentities.current, true)))
      .limit(1);
    return row ?? null;
  }

  async listHistoryByDeviceId(deviceId: string): Promise<MatterIdentityRow[]> {
    return this.database.db
      .select()
      .from(matterIdentities)
      .where(eq(matterIdentities.deviceId, deviceId))
      .orderBy(desc(matterIdentities.createdAt), desc(matterIdentities.id));
  }

  async list(filter: ListMatterIdentitiesFilter, limit: number): Promise<MatterIdentityRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceId) {
      conditions.push(eq(matterIdentities.deviceId, filter.deviceId));
    }
    if (filter.status) {
      conditions.push(eq(matterIdentities.status, filter.status));
    }
    if (filter.cursor) {
      const cond = or(
        lt(matterIdentities.createdAt, filter.cursor.createdAt),
        and(
          eq(matterIdentities.createdAt, filter.cursor.createdAt),
          lt(matterIdentities.id, filter.cursor.id),
        ),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(matterIdentities)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(matterIdentities.createdAt), desc(matterIdentities.id))
      .limit(limit);
  }

  async create(row: NewMatterIdentityRow, tx?: AuraTransaction): Promise<MatterIdentityRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(matterIdentities).values(row).returning();
    return inserted!;
  }

  async update(
    id: string,
    patch: Partial<Omit<MatterIdentityRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<MatterIdentityRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(matterIdentities)
      .set(patch)
      .where(eq(matterIdentities.id, id))
      .returning();
    return updated ?? null;
  }

  /**
   * Compare-and-set guard on `credential_kind = 'none'` to prevent concurrent double issuance (Spec §2.8).
   */
  async compareAndSetIssue(
    id: string,
    patch: Partial<Omit<MatterIdentityRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<MatterIdentityRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(matterIdentities)
      .set(patch)
      .where(and(eq(matterIdentities.id, id), eq(matterIdentities.credentialKind, 'none')))
      .returning();
    return updated ?? null;
  }
}
