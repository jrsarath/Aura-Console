import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { MatterIdentitiesModule } from '@/modules/matterIdentities/matterIdentities.module';
import { CommissioningController } from './commissioning.controller';
import { CommissioningRepository } from './commissioning.repository';
import { CommissioningService } from './commissioning.service';

@Module({
  imports: [AuditModule, DevicesModule, MatterIdentitiesModule],
  controllers: [CommissioningController],
  providers: [CommissioningRepository, CommissioningService],
  exports: [CommissioningService, CommissioningRepository],
})
export class CommissioningModule {}
