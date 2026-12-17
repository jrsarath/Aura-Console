import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { FirmwareArtifactsModule } from '@/modules/firmware-artifacts/firmware-artifacts.module';
import { FirmwareReleasesModule } from '@/modules/firmware-releases/firmware-releases.module';
import { HardwareRevisionsModule } from '@/modules/hardware-revisions/hardware-revisions.module';
import { ManufacturingCredentialsModule } from '@/modules/manufacturing-credentials/manufacturing-credentials.module';
import { ManufacturingProfilesModule } from '@/modules/manufacturing-profiles/manufacturing-profiles.module';
import { ProductsModule } from '@/modules/products/products.module';
import { ProvisioningJobsController } from './provisioning-jobs.controller';
import { ProvisioningJobsRepository } from './provisioning-jobs.repository';
import { ProvisioningJobsService } from './provisioning-jobs.service';

@Module({
  imports: [
    AuditModule,
    DevicesModule,
    ProductsModule,
    HardwareRevisionsModule,
    ManufacturingProfilesModule,
    FirmwareReleasesModule,
    FirmwareArtifactsModule,
    ManufacturingCredentialsModule,
  ],
  controllers: [ProvisioningJobsController],
  providers: [ProvisioningJobsRepository, ProvisioningJobsService],
  exports: [ProvisioningJobsService, ProvisioningJobsRepository],
})
export class ProvisioningJobsModule {}
