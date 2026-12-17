import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  manufacturingProfiles,
  type ManufacturingProfileRow,
  type NewManufacturingProfileRow,
} from './manufacturing-profiles.schema';

@Injectable()
export class ManufacturingProfilesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<ManufacturingProfileRow | null> {
    const rows = await this.database.db
      .select()
      .from(manufacturingProfiles)
      .where(eq(manufacturingProfiles.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: { productId?: string; hardwareRevisionId?: string; active?: boolean; cursor?: PaginationCursor },
    limit: number,
  ): Promise<ManufacturingProfileRow[]> {
    const conditions: SQL[] = [];
    if (filter.productId) {
      conditions.push(eq(manufacturingProfiles.productId, filter.productId));
    }
    if (filter.hardwareRevisionId) {
      conditions.push(eq(manufacturingProfiles.hardwareRevisionId, filter.hardwareRevisionId));
    }
    if (filter.active !== undefined) {
      conditions.push(eq(manufacturingProfiles.active, filter.active));
    }
    if (filter.cursor) {
      const cond = or(
        lt(manufacturingProfiles.createdAt, filter.cursor.createdAt),
        and(
          eq(manufacturingProfiles.createdAt, filter.cursor.createdAt),
          lt(manufacturingProfiles.id, filter.cursor.id),
        ),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(manufacturingProfiles)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(manufacturingProfiles.createdAt), desc(manufacturingProfiles.id))
      .limit(limit);
  }

  async create(row: NewManufacturingProfileRow): Promise<ManufacturingProfileRow> {
    const [created] = await this.database.db.insert(manufacturingProfiles).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewManufacturingProfileRow>): Promise<ManufacturingProfileRow> {
    const [updated] = await this.database.db
      .update(manufacturingProfiles)
      .set(patch)
      .where(eq(manufacturingProfiles.id, id))
      .returning();
    return updated!;
  }
}
