import type { OtaDeploymentStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import {
  otaAttempts,
  otaDeployments,
  type NewOtaAttemptRow,
  type NewOtaDeploymentRow,
  type OtaAttemptRow,
  type OtaDeploymentRow,
} from './ota-deployments.schema';

@Injectable()
export class OtaDeploymentsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findDeploymentById(id: string): Promise<OtaDeploymentRow | null> {
    const rows = await this.database.db
      .select()
      .from(otaDeployments)
      .where(eq(otaDeployments.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findLiveDeploymentByDeviceId(deviceId: string): Promise<OtaDeploymentRow | null> {
    const rows = await this.database.db
      .select()
      .from(otaDeployments)
      .where(and(eq(otaDeployments.deviceId, deviceId), eq(otaDeployments.terminal, false)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findLiveAttemptByDeploymentId(deploymentId: string, tx?: AuraTransaction): Promise<OtaAttemptRow | null> {
    const executor = tx ?? this.database.db;
    const rows = await executor
      .select()
      .from(otaAttempts)
      .where(and(eq(otaAttempts.deploymentId, deploymentId), eq(otaAttempts.terminal, false)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findAttemptById(id: string): Promise<OtaAttemptRow | null> {
    const rows = await this.database.db.select().from(otaAttempts).where(eq(otaAttempts.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async listAttemptsForDeployment(deploymentId: string): Promise<OtaAttemptRow[]> {
    return this.database.db
      .select()
      .from(otaAttempts)
      .where(eq(otaAttempts.deploymentId, deploymentId))
      .orderBy(desc(otaAttempts.attemptNumber));
  }

  async listDeployments(
    filter: {
      deviceId?: string;
      firmwareReleaseId?: string;
      status?: OtaDeploymentStatus;
      cursor?: PaginationCursor;
    },
    limit: number,
  ): Promise<OtaDeploymentRow[]> {
    const conditions: SQL[] = [];
    if (filter.deviceId) conditions.push(eq(otaDeployments.deviceId, filter.deviceId));
    if (filter.firmwareReleaseId) conditions.push(eq(otaDeployments.firmwareReleaseId, filter.firmwareReleaseId));
    if (filter.status) conditions.push(eq(otaDeployments.status, filter.status));
    if (filter.cursor) {
      const cond = or(
        lt(otaDeployments.createdAt, filter.cursor.createdAt),
        and(eq(otaDeployments.createdAt, filter.cursor.createdAt), lt(otaDeployments.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(otaDeployments)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(otaDeployments.createdAt), desc(otaDeployments.id))
      .limit(limit);
  }

  async createDeployment(row: NewOtaDeploymentRow, tx: AuraTransaction): Promise<OtaDeploymentRow> {
    const [created] = await tx.insert(otaDeployments).values(row).returning();
    return created!;
  }

  async createAttempt(row: NewOtaAttemptRow, tx: AuraTransaction): Promise<OtaAttemptRow> {
    const [created] = await tx.insert(otaAttempts).values(row).returning();
    return created!;
  }

  async updateDeployment(
    id: string,
    patch: Partial<NewOtaDeploymentRow>,
    tx?: AuraTransaction,
  ): Promise<OtaDeploymentRow> {
    const executor = tx ?? this.database.db;
    const [updated] = await executor
      .update(otaDeployments)
      .set(patch)
      .where(eq(otaDeployments.id, id))
      .returning();
    return updated!;
  }

  async incrementAttemptCountAndReset(id: string, now: Date, tx: AuraTransaction): Promise<OtaDeploymentRow> {
    const [updated] = await tx
      .update(otaDeployments)
      .set({
        status: 'requested',
        terminal: false,
        failedAt: null,
        attemptCount: sql`${otaDeployments.attemptCount} + 1`,
        updatedAt: now,
      })
      .where(eq(otaDeployments.id, id))
      .returning();
    return updated!;
  }

  async updateAttempt(id: string, patch: Partial<NewOtaAttemptRow>, tx?: AuraTransaction): Promise<OtaAttemptRow> {
    const executor = tx ?? this.database.db;
    const [updated] = await executor
      .update(otaAttempts)
      .set(patch)
      .where(eq(otaAttempts.id, id))
      .returning();
    return updated!;
  }
}
