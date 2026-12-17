import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { inArray, lt, or, sql } from 'drizzle-orm';
import type { Logger } from 'pino';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { APP_LOGGER } from '@/infrastructure/logger/logger';
import { auditLogs } from '@/modules/audit/audit.schema';
import { AuditService } from '@/modules/audit/audit.service';
import { sessions } from '@/modules/auth/auth.schema';
import { deviceDiagnosticEvents } from '@/modules/diagnostics/diagnostics.schema';
import { downloads } from '@/modules/downloads/downloads.schema';
import { isProvisioningJobStale } from '@/modules/provisioningJobs/provisioningJobs.mapper';
import { provisioningJobs } from '@/modules/provisioningJobs/provisioningJobs.schema';

const SESSIONS_PURGE_INTERVAL_MS = 15 * 60_000;
const DIAGNOSTICS_PURGE_INTERVAL_MS = 60 * 60_000;
const DAILY_PURGE_INTERVAL_MS = 24 * 60 * 60_000;
const STALE_SCAN_INTERVAL_MS = 5 * 60_000;

const SESSIONS_RETENTION_DAYS = 7;
const DIAGNOSTICS_EVENTS_RETENTION_DAYS = 30;
const BATCH_SIZE = 5_000;

@Injectable()
export class RetentionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly warnedStaleJobIds = new Set<string>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(APP_LOGGER) private readonly logger: Logger,
    private readonly database: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.workersEnabled) {
      return;
    }

    const schedule = (name: string, intervalMs: number, fn: () => Promise<unknown>) => {
      const timer = setInterval(() => {
        void fn().catch((err) => {
          this.logger.error({ err, job: name }, 'retention.job_failed');
        });
      }, intervalMs);
      timer.unref();
      this.timers.push(timer);
    };

    schedule('sessions.purge', SESSIONS_PURGE_INTERVAL_MS, () => this.purgeExpiredSessions());
    schedule('diagnostics.purge', DIAGNOSTICS_PURGE_INTERVAL_MS, () =>
      this.purgeOldDiagnosticEvents(),
    );
    schedule('downloads.purge', DAILY_PURGE_INTERVAL_MS, () => this.purgeOldDownloads());
    schedule('audit.purge', DAILY_PURGE_INTERVAL_MS, () => this.purgeOldAuditLogs());
    schedule('provisioning.staleScan', STALE_SCAN_INTERVAL_MS, () =>
      this.scanStaleProvisioningJobs(),
    );
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers.length = 0;
  }

  /**
   * Acquires a PostgreSQL transaction-scoped advisory lock (`pg_try_advisory_xact_lock`)
   * so only a single API instance runs a given background job concurrently (Spec §3.7, M19).
   */
  private async withAdvisoryLock<T>(
    jobName: string,
    fn: () => Promise<T>,
  ): Promise<{ acquired: boolean; result?: T }> {
    return this.database.tx(async (tx) => {
      const lockRes = await tx.execute(
        sql`SELECT pg_try_advisory_xact_lock(hashtext(${`aura:worker:${jobName}`})) AS locked`,
      );
      const locked = Boolean((lockRes.rows[0] as { locked?: boolean } | undefined)?.locked);
      if (!locked) {
        return { acquired: false };
      }
      const result = await fn();
      return { acquired: true, result };
    });
  }

  async purgeExpiredSessions(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - SESSIONS_RETENTION_DAYS * 86_400_000);
    const { acquired, result } = await this.withAdvisoryLock('sessions.purge', async () => {
      const deleted = await this.database.db
        .delete(sessions)
        .where(or(lt(sessions.expiresAt, cutoff), lt(sessions.revokedAt, cutoff)))
        .returning({ id: sessions.id });
      return deleted.length;
    });
    if (acquired && (result ?? 0) > 0) {
      this.logger.info({ deleted: result }, 'retention.sessions_purged');
    }
    return result ?? 0;
  }

  async purgeOldDiagnosticEvents(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - DIAGNOSTICS_EVENTS_RETENTION_DAYS * 86_400_000);
    const { acquired, result } = await this.withAdvisoryLock('diagnostics.purge', async () => {
      const rows = await this.database.db
        .select({ id: deviceDiagnosticEvents.id })
        .from(deviceDiagnosticEvents)
        .where(lt(deviceDiagnosticEvents.createdAt, cutoff))
        .limit(BATCH_SIZE);
      if (rows.length === 0) return 0;
      const deleted = await this.database.db
        .delete(deviceDiagnosticEvents)
        .where(inArray(deviceDiagnosticEvents.id, rows.map((r) => r.id)))
        .returning({ id: deviceDiagnosticEvents.id });
      return deleted.length;
    });
    if (acquired && (result ?? 0) > 0) {
      this.logger.info({ deleted: result }, 'retention.diagnostics_purged');
    }
    return result ?? 0;
  }

  async purgeOldDownloads(now = new Date()): Promise<number> {
    const days = this.config.logging.downloadRecordRetentionDays;
    if (days <= 0) return 0;

    const cutoff = new Date(now.getTime() - days * 86_400_000);
    const { result } = await this.withAdvisoryLock('downloads.purge', async () => {
      const deleted = await this.database.db
        .delete(downloads)
        .where(lt(downloads.createdAt, cutoff))
        .returning({ id: downloads.id });
      return deleted.length;
    });
    return result ?? 0;
  }

  async purgeOldAuditLogs(now = new Date()): Promise<number> {
    const days = this.config.logging.auditLogRetentionDays;
    if (days <= 0) return 0;

    const cutoff = new Date(now.getTime() - days * 86_400_000);
    return this.database.tx(async (tx) => {
      const lockRes = await tx.execute(
        sql`SELECT pg_try_advisory_xact_lock(hashtext('aura:worker:audit.purge')) AS locked`,
      );
      const locked = Boolean((lockRes.rows[0] as { locked?: boolean } | undefined)?.locked);
      if (!locked) return 0;

      // Authorize ★6 append-only trigger for explicit retention purge inside this transaction only
      await tx.execute(sql`SET LOCAL aura.retention = 'on'`);
      const deleted = await tx
        .delete(auditLogs)
        .where(lt(auditLogs.createdAt, cutoff))
        .returning({ id: auditLogs.id });
      if (deleted.length > 0) {
        await this.auditService.record(
          {
            actorType: 'system',
            action: 'retention.purge',
            result: 'success',
            targetType: 'audit_logs',
            metadata: { deletedCount: deleted.length, retentionDays: days },
          },
          { tx },
        );
      }
      return deleted.length;
    });
  }

  /** ★13 Stale provisioning job detector — emits audit warning once per stale job without mutating state. */
  async scanStaleProvisioningJobs(now = new Date()): Promise<number> {
    const { result } = await this.withAdvisoryLock('provisioning.staleScan', async () => {
      const liveJobs = await this.database.db
        .select()
        .from(provisioningJobs)
        .where(inArray(provisioningJobs.status, ['claimed', 'running']));

      let warned = 0;
      for (const job of liveJobs) {
        if (isProvisioningJobStale(job, now) && !this.warnedStaleJobIds.has(job.id)) {
          this.warnedStaleJobIds.add(job.id);
          warned += 1;
          await this.auditService.record({
            actorType: 'system',
            action: 'provisioningJob.staleWarning',
            result: 'failure',
            targetType: 'provisioning_job',
            targetId: job.id,
            metadata: {
              deviceId: job.deviceId,
              status: job.status,
              claimedByAgentId: job.claimedByAgentId,
            },
          });
        }
      }
      return warned;
    });

    return result ?? 0;
  }
}
