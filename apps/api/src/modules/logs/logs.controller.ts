import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import AuditService from '@modules/audit/audit.service';
import DownloadAnalyticsService, { DownloadListQuery } from '@modules/logs/download-analytics.service';

/**
 * Read-only access to the two activity trails: firmware downloads (what devices fetched) and the
 * operator audit log (what people did in the dashboard).
 *
 * The download trail is available to every signed-in role because it is operational data; the audit log
 * is admin-only because it exposes other operators' actions and source addresses.
 *
 * Note the route order: `downloads/stats` is declared before any `downloads/:id`-shaped route would be,
 * and both live under the same capability, so the ordering requirement is satisfied by construction.
 */
@Controller('api/admin')
@UseGuards(CapabilityGuard)
export class LogsController {
  constructor(private readonly downloadAnalytics: DownloadAnalyticsService, private readonly auditService: AuditService) {}

  @Get('downloads')
  @RequireCapability('downloads:read')
  public async listDownloads(@Req() req: Request) {
    return this.downloadAnalytics.list(req.query as DownloadListQuery);
  }

  @Get('downloads/stats')
  @RequireCapability('downloads:read')
  public async downloadStats(@Req() req: Request) {
    const rawDays = (req.query as { days?: unknown }).days;
    const days = typeof rawDays === 'string' ? Number.parseInt(rawDays, 10) : Number.NaN;

    return this.downloadAnalytics.stats(days);
  }

  @Get('audit-logs')
  @RequireCapability('audit:read')
  public async listAuditLogs(@Req() req: Request) {
    return this.auditService.list(req.query as Record<string, unknown>);
  }
}

export default LogsController;
