import type { OnboardingAssetKind, OnboardingAssetStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import {
  matterOnboardingAssets,
  type MatterOnboardingAssetRow,
  type NewMatterOnboardingAssetRow,
} from './onboardingAssets.schema';

@Injectable()
export class OnboardingAssetsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string, tx?: AuraTransaction): Promise<MatterOnboardingAssetRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(matterOnboardingAssets)
      .where(eq(matterOnboardingAssets.id, id))
      .limit(1);
    return row ?? null;
  }

  async list(filter: {
    deviceId?: string;
    assetKind?: OnboardingAssetKind;
    status?: OnboardingAssetStatus;
  }): Promise<MatterOnboardingAssetRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceId) conditions.push(eq(matterOnboardingAssets.deviceId, filter.deviceId));
    if (filter.assetKind) conditions.push(eq(matterOnboardingAssets.assetKind, filter.assetKind));
    if (filter.status) conditions.push(eq(matterOnboardingAssets.status, filter.status));

    return this.database.db
      .select()
      .from(matterOnboardingAssets)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(matterOnboardingAssets.createdAt), desc(matterOnboardingAssets.id));
  }

  async findActiveByDeviceAndKind(
    deviceId: string,
    assetKind: OnboardingAssetKind,
    tx?: AuraTransaction,
  ): Promise<MatterOnboardingAssetRow | null> {
    const db = tx ?? this.database.db;
    const [row] = await db
      .select()
      .from(matterOnboardingAssets)
      .where(
        and(
          eq(matterOnboardingAssets.deviceId, deviceId),
          eq(matterOnboardingAssets.assetKind, assetKind),
          inArray(matterOnboardingAssets.status, ['generated', 'validated']),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async create(
    row: NewMatterOnboardingAssetRow,
    tx?: AuraTransaction,
  ): Promise<MatterOnboardingAssetRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(matterOnboardingAssets).values(row).returning();
    return inserted!;
  }

  async update(
    id: string,
    patch: Partial<Omit<MatterOnboardingAssetRow, 'id' | 'createdAt'>>,
    tx?: AuraTransaction,
  ): Promise<MatterOnboardingAssetRow | null> {
    const db = tx ?? this.database.db;
    const [updated] = await db
      .update(matterOnboardingAssets)
      .set(patch)
      .where(eq(matterOnboardingAssets.id, id))
      .returning();
    return updated ?? null;
  }

  async supersedeActiveForDevice(deviceId: string, tx: AuraTransaction): Promise<number> {
    const now = new Date();
    const updated = await tx
      .update(matterOnboardingAssets)
      .set({
        status: 'superseded',
        supersededAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(matterOnboardingAssets.deviceId, deviceId),
          inArray(matterOnboardingAssets.status, ['generated', 'validated']),
        ),
      )
      .returning({ id: matterOnboardingAssets.id });
    return updated.length;
  }
}
