import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadAppConfig, type AppConfig } from '@/config/env.schema';
import { DatabaseModule } from '@/infrastructure/database/database.module';
import { APP_LOGGER, createAppLogger } from '@/infrastructure/logger/logger';
import { MetricsServerService } from '@/infrastructure/metrics/metricsServer';
import { InMemorySlidingWindowRateLimiter, RATE_LIMITER } from '@/infrastructure/rateLimit/rateLimiter';
import { AgentCredentialsModule } from '@/modules/agentCredentials/agentCredentials.module';
import { AgentProvisioningModule } from '@/modules/agentProvisioning/agentProvisioning.module';
import { AuditModule } from '@/modules/audit/audit.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { CommissioningModule } from '@/modules/commissioning/commissioning.module';
import { DeviceSurfaceModule } from '@/modules/deviceSurface/deviceSurface.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { DiagnosticsModule } from '@/modules/diagnostics/diagnostics.module';
import { DownloadsModule } from '@/modules/downloads/downloads.module';
import { FirmwareArtifactsModule } from '@/modules/firmwareArtifacts/firmwareArtifacts.module';
import { FirmwareReleasesModule } from '@/modules/firmwareReleases/firmwareReleases.module';
import { HardwareRevisionsModule } from '@/modules/hardwareRevisions/hardwareRevisions.module';
import { HealthController } from '@/modules/health/health.controller';
import { LabelStudioModule } from '@/modules/labelStudio/labelStudio.module';
import { ManufacturingBatchesModule } from '@/modules/manufacturingBatches/manufacturingBatches.module';
import { ManufacturingCredentialsModule } from '@/modules/manufacturingCredentials/manufacturingCredentials.module';
import { ManufacturingProfilesModule } from '@/modules/manufacturingProfiles/manufacturingProfiles.module';
import { MatterIdentitiesModule } from '@/modules/matterIdentities/matterIdentities.module';
import { OnboardingAssetsModule } from '@/modules/onboardingAssets/onboardingAssets.module';
import { OtaDeploymentsModule } from '@/modules/otaDeployments/otaDeployments.module';
import { ProductsModule } from '@/modules/products/products.module';
import { ProvisioningJobsModule } from '@/modules/provisioningJobs/provisioningJobs.module';
import { RetentionModule } from '@/modules/retention/retention.module';
import { SearchModule } from '@/modules/search/search.module';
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
    MatterIdentitiesModule,
    OnboardingAssetsModule,
    LabelStudioModule,
    CommissioningModule,
    DiagnosticsModule,
    RetentionModule,
    SearchModule,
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
    MetricsServerService,
  ],
  exports: [APP_CONFIG, APP_LOGGER, RATE_LIMITER],
})
export class AppModule {}
