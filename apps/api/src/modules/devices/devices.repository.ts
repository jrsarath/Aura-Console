import type { CommissioningStatus, DeviceStatus, ProvisioningStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, lt, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { deviceSequences, devices, type DeviceRow, type NewDeviceRow } from './devices.schema';

export interface DeviceListFilter {
  status?: DeviceStatus;
  productId?: string;
  manufacturingBatchId?: string;
  provisioningStatus?: ProvisioningStatus;
  commissioningStatus?: CommissioningStatus;
  q?: string;
  cursor?: PaginationCursor;
}

@Injectable()
export class DevicesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string, tx?: AuraTransaction): Promise<DeviceRow | null> {
    const executor = tx ?? this.database.db;
    const rows = await executor.select().from(devices).where(eq(devices.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findByPublicDeviceId(publicDeviceId: string): Promise<DeviceRow | null> {
    const rows = await this.database.db
      .select()
      .from(devices)
      .where(eq(devices.publicDeviceId, publicDeviceId))
      .limit(1);
    return rows[0] ?? null;
  }

  async nextSequence(productId: string, tx: AuraTransaction): Promise<number> {
    const rows = await tx
      .insert(deviceSequences)
      .values({ productId, lastSequence: 1 })
      .onConflictDoUpdate({
        target: deviceSequences.productId,
        set: { lastSequence: sql`${deviceSequences.lastSequence} + 1` },
      })
      .returning({ lastSequence: deviceSequences.lastSequence });

    return rows[0]!.lastSequence;
  }

  async getCurrentSequence(productId: string): Promise<number> {
    const rows = await this.database.db
      .select({ lastSequence: deviceSequences.lastSequence })
      .from(deviceSequences)
      .where(eq(deviceSequences.productId, productId))
      .limit(1);
    return rows[0]?.lastSequence ?? 0;
  }

  async create(row: NewDeviceRow, tx?: AuraTransaction): Promise<DeviceRow> {
    const executor = tx ?? this.database.db;
    const [created] = await executor.insert(devices).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewDeviceRow>, tx?: AuraTransaction): Promise<DeviceRow> {
    const executor = tx ?? this.database.db;
    const [updated] = await executor.update(devices).set(patch).where(eq(devices.id, id)).returning();
    return updated!;
  }

  async list(filter: DeviceListFilter, limit: number): Promise<DeviceRow[]> {
    const conditions: SQL[] = [];
    if (filter.status) {
      conditions.push(eq(devices.status, filter.status));
    }
    if (filter.productId) {
      conditions.push(eq(devices.productId, filter.productId));
    }
    if (filter.manufacturingBatchId) {
      conditions.push(eq(devices.manufacturingBatchId, filter.manufacturingBatchId));
    }
    if (filter.provisioningStatus) {
      conditions.push(eq(devices.provisioningStatus, filter.provisioningStatus));
    }
    if (filter.commissioningStatus) {
      conditions.push(eq(devices.commissioningStatus, filter.commissioningStatus));
    }
    if (filter.q) {
      const pattern = `%${filter.q.trim()}%`;
      const qCond = or(
        ilike(devices.publicDeviceId, pattern),
        ilike(devices.serialNumber, pattern),
        ilike(devices.macAddress, pattern),
        ilike(devices.efuseId, pattern),
      );
      if (qCond) conditions.push(qCond);
    }
    if (filter.cursor) {
      const cond = or(
        lt(devices.createdAt, filter.cursor.createdAt),
        and(eq(devices.createdAt, filter.cursor.createdAt), lt(devices.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(devices)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(devices.createdAt), desc(devices.id))
      .limit(limit);
  }
}
