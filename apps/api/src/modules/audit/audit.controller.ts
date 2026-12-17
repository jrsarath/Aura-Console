import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequireCapability } from '@/common/auth/rbac';
import { ExportAuditLogsQueryDto, ListAuditLogsQueryDto } from './audit.dto';
import { AuditService } from './audit.service';
import { formatAuditLogsCsv } from './audit.utils';

@Controller('api/admin/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequireCapability('audit:read')
  async list(@Query() query: ListAuditLogsQueryDto) {
    return this.auditService.list({
      actor: query.actor,
      action: query.action,
      result: query.result,
      targetType: query.targetType,
      targetId: query.targetId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get('export')
  @RequireCapability('audit:read')
  async exportLogs(@Query() query: ExportAuditLogsQueryDto, @Res() res: Response): Promise<void> {
    const format = query.format ?? 'csv';
    const rows = await this.auditService.exportRows({
      actor: query.actor,
      action: query.action,
      result: query.result,
      targetType: query.targetType,
      targetId: query.targetId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });

    await this.auditService.record({
      action: 'audit.export',
      result: 'success',
      targetType: 'audit_logs',
      metadata: { format, rowCount: rows.length },
    });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    if (format === 'ndjson') {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="aura-audit-${timestamp}.ndjson"`);
      const payload = rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length > 0 ? '\n' : '');
      res.status(200).send(payload);
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="aura-audit-${timestamp}.csv"`);
    res.status(200).send(formatAuditLogsCsv(rows));
  }
}
