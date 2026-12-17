import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { ManufacturingCredentialsController } from './manufacturingCredentials.controller';
import { ManufacturingCredentialsRepository } from './manufacturingCredentials.repository';
import { ManufacturingCredentialsService } from './manufacturingCredentials.service';

@Module({
  imports: [AuditModule],
  controllers: [ManufacturingCredentialsController],
  providers: [ManufacturingCredentialsRepository, ManufacturingCredentialsService],
  exports: [ManufacturingCredentialsService, ManufacturingCredentialsRepository],
})
export class ManufacturingCredentialsModule {}
