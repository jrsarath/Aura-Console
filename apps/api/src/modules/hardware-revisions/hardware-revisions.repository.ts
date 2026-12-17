import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  hardwareRevisions,
  type HardwareRevisionRow,
  type NewHardwareRevisionRow,
} from './hardware-revisions.schema';

@Injectable()
export class HardwareRevisionsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<HardwareRevisionRow | null> {
    const rows = await this.database.db
      .select()
      .from(hardwareRevisions)
      .where(eq(hardwareRevisions.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: { productId?: string; active?: boolean; cursor?: PaginationCursor },
    limit: number,
  ): Promise<HardwareRevisionRow[]> {
    const conditions: SQL[] = [];
    if (filter.productId) {
      conditions.push(eq(hardwareRevisions.productId, filter.productId));
    }
    if (filter.active !== undefined) {
      conditions.push(eq(hardwareRevisions.active, filter.active));
    }
    if (filter.cursor) {
      const cond = or(
        lt(hardwareRevisions.createdAt, filter.cursor.createdAt),
        and(eq(hardwareRevisions.createdAt, filter.cursor.createdAt), lt(hardwareRevisions.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(hardwareRevisions)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(hardwareRevisions.createdAt), desc(hardwareRevisions.id))
      .limit(limit);
  }

  async create(row: NewHardwareRevisionRow): Promise<HardwareRevisionRow> {
    const [created] = await this.database.db.insert(hardwareRevisions).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewHardwareRevisionRow>): Promise<HardwareRevisionRow> {
    const [updated] = await this.database.db
      .update(hardwareRevisions)
      .set(patch)
      .where(eq(hardwareRevisions.id, id))
      .returning();
    return updated!;
  }
}
