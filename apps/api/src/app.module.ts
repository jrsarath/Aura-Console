import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadAppConfig, type AppConfig } from '@/config/env.schema';
import { DatabaseModule } from '@/infrastructure/database/database.module';
import { APP_LOGGER, createAppLogger } from '@/infrastructure/logger/logger';
import { InMemorySlidingWindowRateLimiter, RATE_LIMITER } from '@/infrastructure/rate-limit/rate-limiter';
import { AgentCredentialsModule } from '@/modules/agent-credentials/agent-credentials.module';
import { AgentProvisioningModule } from '@/modules/agent-provisioning/agent-provisioning.module';
import { AuditModule } from '@/modules/audit/audit.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { DeviceSurfaceModule } from '@/modules/device-surface/device-surface.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { DownloadsModule } from '@/modules/downloads/downloads.module';
import { FirmwareArtifactsModule } from '@/modules/firmware-artifacts/firmware-artifacts.module';
import { FirmwareReleasesModule } from '@/modules/firmware-releases/firmware-releases.module';
import { HardwareRevisionsModule } from '@/modules/hardware-revisions/hardware-revisions.module';
import { HealthController } from '@/modules/health/health.controller';
import { ManufacturingBatchesModule } from '@/modules/manufacturing-batches/manufacturing-batches.module';
import { ManufacturingCredentialsModule } from '@/modules/manufacturing-credentials/manufacturing-credentials.module';
import { ManufacturingProfilesModule } from '@/modules/manufacturing-profiles/manufacturing-profiles.module';
import { OtaDeploymentsModule } from '@/modules/ota-deployments/ota-deployments.module';
import { ProductsModule } from '@/modules/products/products.module';
import { ProvisioningJobsModule } from '@/modules/provisioning-jobs/provisioning-jobs.module';
import { SigningModule } from '@/modules/signing/signing.module';
import { UsersModule } from '@/modules/users/users.module';

@Global()
@Module({
  imports: [
    DatabaseModule,
    AuditModule,
    AuthModule,
    UsersModule,
    ProductsModule,
    HardwareRevisionsModule,
    ManufacturingProfilesModule,
    ManufacturingBatchesModule,
    DevicesModule,
    SigningModule,
    DownloadsModule,
    FirmwareArtifactsModule,
    FirmwareReleasesModule,
    OtaDeploymentsModule,
    DeviceSurfaceModule,
    AgentCredentialsModule,
    ManufacturingCredentialsModule,
    ProvisioningJobsModule,
    AgentProvisioningModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => loadAppConfig(process.env),
    },
    {
      provide: APP_LOGGER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createAppLogger(config),
    },
    {
      provide: RATE_LIMITER,
      useFactory: () => new InMemorySlidingWindowRateLimiter(),
    },
  ],
  exports: [APP_CONFIG, APP_LOGGER, RATE_LIMITER],
})
export class AppModule {}
