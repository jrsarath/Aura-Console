import type { FirmwareChannel, FirmwareReleaseStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { devices, type DeviceRow } from '@/modules/devices/devices.schema';
import {
  firmwareReleases,
  type FirmwareReleaseRow,
  type NewFirmwareReleaseRow,
} from './firmware-releases.schema';

@Injectable()
export class FirmwareReleasesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<FirmwareReleaseRow | null> {
    const rows = await this.database.db
      .select()
      .from(firmwareReleases)
      .where(eq(firmwareReleases.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: {
      productId?: string;
      status?: FirmwareReleaseStatus;
      channel?: FirmwareChannel;
      cursor?: PaginationCursor;
    },
    limit: number,
  ): Promise<FirmwareReleaseRow[]> {
    const conditions: SQL[] = [];
    if (filter.productId) {
      conditions.push(eq(firmwareReleases.productId, filter.productId));
    }
    if (filter.status) {
      conditions.push(eq(firmwareReleases.status, filter.status));
    }
    if (filter.channel) {
      conditions.push(eq(firmwareReleases.channel, filter.channel));
    }
    if (filter.cursor) {
      const cond = or(
        lt(firmwareReleases.createdAt, filter.cursor.createdAt),
        and(eq(firmwareReleases.createdAt, filter.cursor.createdAt), lt(firmwareReleases.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(firmwareReleases)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(firmwareReleases.createdAt), desc(firmwareReleases.id))
      .limit(limit);
  }

  async create(row: NewFirmwareReleaseRow): Promise<FirmwareReleaseRow> {
    const [created] = await this.database.db.insert(firmwareReleases).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewFirmwareReleaseRow>): Promise<FirmwareReleaseRow> {
    const [updated] = await this.database.db
      .update(firmwareReleases)
      .set(patch)
      .where(eq(firmwareReleases.id, id))
      .returning();
    return updated!;
  }

  async findDevicesOnRelease(releaseId: string): Promise<DeviceRow[]> {
    return this.database.db
      .select()
      .from(devices)
      .where(eq(devices.currentFirmwareReleaseId, releaseId))
      .orderBy(desc(devices.updatedAt));
  }
}
