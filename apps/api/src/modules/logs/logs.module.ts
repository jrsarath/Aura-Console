import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import LogsController from '@modules/logs/logs.controller';
import DownloadAnalyticsService from '@modules/logs/download-analytics.service';

@Module({
  imports: [AuditModule],
  controllers: [LogsController],
  providers: [DownloadAnalyticsService],
  exports: [DownloadAnalyticsService],
})
export class LogsModule {}

export default LogsModule;
