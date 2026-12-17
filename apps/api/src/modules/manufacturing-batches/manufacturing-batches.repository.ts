import type { BatchStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { devices } from '@/modules/devices/devices.schema';
import {
  manufacturingBatches,
  type ManufacturingBatchRow,
  type NewManufacturingBatchRow,
} from './manufacturing-batches.schema';

@Injectable()
export class ManufacturingBatchesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<ManufacturingBatchRow | null> {
    const rows = await this.database.db
      .select()
      .from(manufacturingBatches)
      .where(eq(manufacturingBatches.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async countDevicesForBatches(batchIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (batchIds.length === 0) return map;

    const rows = await this.database.db
      .select({
        batchId: devices.manufacturingBatchId,
        total: count(),
      })
      .from(devices)
      .where(inArray(devices.manufacturingBatchId, batchIds))
      .groupBy(devices.manufacturingBatchId);

    for (const row of rows) {
      if (row.batchId) {
        map.set(row.batchId, row.total);
      }
    }
    return map;
  }

  async list(
    filter: { productId?: string; status?: BatchStatus; cursor?: PaginationCursor },
    limit: number,
  ): Promise<ManufacturingBatchRow[]> {
    const conditions: SQL[] = [];
    if (filter.productId) {
      conditions.push(eq(manufacturingBatches.productId, filter.productId));
    }
    if (filter.status) {
      conditions.push(eq(manufacturingBatches.status, filter.status));
    }
    if (filter.cursor) {
      const cond = or(
        lt(manufacturingBatches.createdAt, filter.cursor.createdAt),
        and(
          eq(manufacturingBatches.createdAt, filter.cursor.createdAt),
          lt(manufacturingBatches.id, filter.cursor.id),
        ),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(manufacturingBatches)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(manufacturingBatches.createdAt), desc(manufacturingBatches.id))
      .limit(limit);
  }

  async create(row: NewManufacturingBatchRow): Promise<ManufacturingBatchRow> {
    const [created] = await this.database.db.insert(manufacturingBatches).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewManufacturingBatchRow>): Promise<ManufacturingBatchRow> {
    const [updated] = await this.database.db
      .update(manufacturingBatches)
      .set(patch)
      .where(eq(manufacturingBatches.id, id))
      .returning();
    return updated!;
  }
}
