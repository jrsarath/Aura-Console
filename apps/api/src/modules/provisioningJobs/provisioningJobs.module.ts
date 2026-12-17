import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { FirmwareArtifactsModule } from '@/modules/firmwareArtifacts/firmwareArtifacts.module';
import { FirmwareReleasesModule } from '@/modules/firmwareReleases/firmwareReleases.module';
import { HardwareRevisionsModule } from '@/modules/hardwareRevisions/hardwareRevisions.module';
import { ManufacturingCredentialsModule } from '@/modules/manufacturingCredentials/manufacturingCredentials.module';
import { ManufacturingProfilesModule } from '@/modules/manufacturingProfiles/manufacturingProfiles.module';
import { MatterIdentitiesModule } from '@/modules/matterIdentities/matterIdentities.module';
import { ProductsModule } from '@/modules/products/products.module';
import { ProvisioningJobsController } from './provisioningJobs.controller';
import { ProvisioningJobsRepository } from './provisioningJobs.repository';
import { ProvisioningJobsService } from './provisioningJobs.service';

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
    MatterIdentitiesModule,
  ],
  controllers: [ProvisioningJobsController],
  providers: [ProvisioningJobsRepository, ProvisioningJobsService],
  exports: [ProvisioningJobsService, ProvisioningJobsRepository],
})
export class ProvisioningJobsModule {}
