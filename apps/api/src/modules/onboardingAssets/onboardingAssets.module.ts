import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { MatterIdentitiesModule } from '@/modules/matterIdentities/matterIdentities.module';
import { OnboardingAssetsController } from './onboardingAssets.controller';
import { OnboardingAssetsRepository } from './onboardingAssets.repository';
import { OnboardingAssetsService } from './onboardingAssets.service';

@Module({
  imports: [AuditModule, DevicesModule, MatterIdentitiesModule],
  controllers: [OnboardingAssetsController],
  providers: [OnboardingAssetsRepository, OnboardingAssetsService],
  exports: [OnboardingAssetsService, OnboardingAssetsRepository],
})
export class OnboardingAssetsModule {}
