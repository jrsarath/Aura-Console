import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { ManufacturingCredentialsController } from './manufacturing-credentials.controller';
import { ManufacturingCredentialsRepository } from './manufacturing-credentials.repository';
import { ManufacturingCredentialsService } from './manufacturing-credentials.service';

@Module({
  imports: [AuditModule],
  controllers: [ManufacturingCredentialsController],
  providers: [ManufacturingCredentialsRepository, ManufacturingCredentialsService],
  exports: [ManufacturingCredentialsService, ManufacturingCredentialsRepository],
})
export class ManufacturingCredentialsModule {}
