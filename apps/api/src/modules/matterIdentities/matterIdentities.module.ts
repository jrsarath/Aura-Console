import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { ManufacturingProfilesModule } from '@/modules/manufacturingProfiles/manufacturingProfiles.module';
import { ProductsModule } from '@/modules/products/products.module';
import { MatterIdentitiesController } from './matterIdentities.controller';
import { MatterIdentitiesRepository } from './matterIdentities.repository';
import { MatterIdentitiesService } from './matterIdentities.service';

@Module({
  imports: [AuditModule, DevicesModule, ProductsModule, ManufacturingProfilesModule],
  controllers: [MatterIdentitiesController],
  providers: [MatterIdentitiesRepository, MatterIdentitiesService],
  exports: [MatterIdentitiesService, MatterIdentitiesRepository],
})
export class MatterIdentitiesModule {}
