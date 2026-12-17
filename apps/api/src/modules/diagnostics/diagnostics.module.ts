import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { DiagnosticsController } from './diagnostics.controller';
import { DiagnosticsRepository } from './diagnostics.repository';
import { DiagnosticsService } from './diagnostics.service';

@Module({
  imports: [AuditModule, DevicesModule],
  controllers: [DiagnosticsController],
  providers: [DiagnosticsRepository, DiagnosticsService],
  exports: [DiagnosticsService, DiagnosticsRepository],
})
export class DiagnosticsModule {}
