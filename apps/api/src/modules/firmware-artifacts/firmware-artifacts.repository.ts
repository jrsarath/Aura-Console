import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  firmwareArtifacts,
  type FirmwareArtifactRow,
  type NewFirmwareArtifactRow,
} from './firmware-artifacts.schema';

@Injectable()
export class FirmwareArtifactsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<FirmwareArtifactRow | null> {
    const rows = await this.database.db
      .select()
      .from(firmwareArtifacts)
      .where(eq(firmwareArtifacts.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: { deviceTarget?: string; cursor?: PaginationCursor },
    limit: number,
  ): Promise<FirmwareArtifactRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceTarget) {
      conditions.push(eq(firmwareArtifacts.deviceTarget, filter.deviceTarget));
    }
    if (filter.cursor) {
      const cond = or(
        lt(firmwareArtifacts.createdAt, filter.cursor.createdAt),
        and(eq(firmwareArtifacts.createdAt, filter.cursor.createdAt), lt(firmwareArtifacts.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(firmwareArtifacts)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(firmwareArtifacts.createdAt), desc(firmwareArtifacts.id))
      .limit(limit);
  }

  async create(row: NewFirmwareArtifactRow): Promise<FirmwareArtifactRow> {
    const [created] = await this.database.db.insert(firmwareArtifacts).values(row).returning();
    return created!;
  }
}
