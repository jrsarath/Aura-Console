import http, { type Server } from 'node:http';
import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { Logger } from 'pino';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { APP_LOGGER } from '@/infrastructure/logger/logger';
import { otaDeployments } from '@/modules/otaDeployments/otaDeployments.schema';
import { provisioningJobs } from '@/modules/provisioningJobs/provisioningJobs.schema';

/**
 * ★20 Opt-in Prometheus metrics listener bound strictly to 127.0.0.1:${METRICS_PORT}.
 * Disabled by default (`METRICS_PORT=0`).
 */
@Injectable()
export class MetricsServerService implements OnApplicationBootstrap, OnModuleDestroy {
  private server: Server | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(APP_LOGGER) private readonly logger: Logger,
    private readonly database: DatabaseService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.metricsPort <= 0) {
      return;
    }

    this.server = http.createServer((req, res) => {
      if (req.method !== 'GET' || req.url !== '/metrics') {
        res.statusCode = 404;
        res.end('Not Found\n');
        return;
      }
      void this.renderMetrics()
        .then((body) => {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
          res.end(body);
        })
        .catch(() => {
          res.statusCode = 500;
          res.end('# metrics_error 1\n');
        });
    });

    this.server.listen(this.config.metricsPort, '127.0.0.1', () => {
      this.logger.info({ port: this.config.metricsPort }, 'metrics.listening_loopback');
    });
    this.server.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }

  async renderMetrics(): Promise<string> {
    const [activeProv] = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(provisioningJobs)
      .where(eq(provisioningJobs.terminal, false));

    const [activeOta] = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(otaDeployments)
      .where(eq(otaDeployments.terminal, false));

    const mem = process.memoryUsage();
    return [
      '# HELP aura_process_uptime_seconds Process uptime in seconds',
      '# TYPE aura_process_uptime_seconds gauge',
      `aura_process_uptime_seconds ${Math.floor(process.uptime())}`,
      '# HELP aura_process_resident_memory_bytes Resident set size in bytes',
      '# TYPE aura_process_resident_memory_bytes gauge',
      `aura_process_resident_memory_bytes ${mem.rss}`,
      '# HELP aura_provisioning_jobs_active Non-terminal provisioning jobs',
      '# TYPE aura_provisioning_jobs_active gauge',
      `aura_provisioning_jobs_active ${activeProv?.count ?? 0}`,
      '# HELP aura_ota_deployments_active Non-terminal OTA deployments',
      '# TYPE aura_ota_deployments_active gauge',
      `aura_ota_deployments_active ${activeOta?.count ?? 0}`,
      '',
    ].join('\n');
  }
}
