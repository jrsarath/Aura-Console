import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import {
  matterManufacturingCredentials,
  type MatterManufacturingCredentialRow,
  type NewMatterManufacturingCredentialRow,
} from './manufacturing-credentials.schema';

@Injectable()
export class ManufacturingCredentialsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findCurrentByDeviceId(deviceId: string): Promise<MatterManufacturingCredentialRow | null> {
    const [row] = await this.database.db
      .select()
      .from(matterManufacturingCredentials)
      .where(
        and(
          eq(matterManufacturingCredentials.deviceId, deviceId),
          eq(matterManufacturingCredentials.current, true),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async listHistoryByDeviceId(deviceId: string): Promise<MatterManufacturingCredentialRow[]> {
    return this.database.db
      .select()
      .from(matterManufacturingCredentials)
      .where(eq(matterManufacturingCredentials.deviceId, deviceId))
      .orderBy(desc(matterManufacturingCredentials.recordedAt));
  }

  async recordForDevice(
    input: NewMatterManufacturingCredentialRow,
    tx?: AuraTransaction,
  ): Promise<MatterManufacturingCredentialRow> {
    const run = async (executor: AuraTransaction): Promise<MatterManufacturingCredentialRow> => {
      const now = input.recordedAt ?? new Date();
      await executor
        .update(matterManufacturingCredentials)
        .set({
          current: false,
          supersededAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(matterManufacturingCredentials.deviceId, input.deviceId),
            eq(matterManufacturingCredentials.current, true),
          ),
        );

      const [inserted] = await executor
        .insert(matterManufacturingCredentials)
        .values({
          ...input,
          current: true,
        })
        .returning();
      return inserted!;
    };

    if (tx) {
      return run(tx);
    }
    return this.database.tx(async (innerTx) => run(innerTx));
  }
}
