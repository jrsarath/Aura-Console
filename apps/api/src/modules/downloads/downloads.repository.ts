import type { DownloadStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, lt, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { downloads, type DownloadRow, type NewDownloadRow } from './downloads.schema';

@Injectable()
export class DownloadsRepository {
  constructor(private readonly database: DatabaseService) {}

  async create(row: NewDownloadRow): Promise<void> {
    await this.database.db.insert(downloads).values(row);
  }

  async list(
    filter: { device?: string; status?: DownloadStatus; cursor?: PaginationCursor },
    limit: number,
  ): Promise<DownloadRow[]> {
    const conditions: SQL[] = [];
    if (filter.device) {
      conditions.push(eq(downloads.device, filter.device));
    }
    if (filter.status) {
      conditions.push(eq(downloads.status, filter.status));
    }
    if (filter.cursor) {
      const cond = or(
        lt(downloads.createdAt, filter.cursor.createdAt),
        and(eq(downloads.createdAt, filter.cursor.createdAt), lt(downloads.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(downloads)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(downloads.createdAt), desc(downloads.id))
      .limit(limit);
  }

  async aggregateStats(since: Date): Promise<{ device: string; total: number; succeeded: number; failed: number }[]> {
    const rows = await this.database.db
      .select({
        device: downloads.device,
        total: sql<number>`count(*)::int`,
        succeeded: sql<number>`count(*) filter (where ${downloads.status} = 'success')::int`,
        failed: sql<number>`count(*) filter (where ${downloads.status} = 'failed')::int`,
      })
      .from(downloads)
      .where(gte(downloads.createdAt, since))
      .groupBy(downloads.device);

    return rows;
  }
}
