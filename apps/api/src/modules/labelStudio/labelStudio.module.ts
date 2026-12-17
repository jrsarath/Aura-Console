import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit/audit.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { HardwareRevisionsModule } from '@/modules/hardwareRevisions/hardwareRevisions.module';
import { OnboardingAssetsModule } from '@/modules/onboardingAssets/onboardingAssets.module';
import { ProductsModule } from '@/modules/products/products.module';
import { LabelStudioController } from './labelStudio.controller';
import { LabelStudioRepository } from './labelStudio.repository';
import { LabelStudioService } from './labelStudio.service';

@Module({
  imports: [
    AuditModule,
    DevicesModule,
    ProductsModule,
    HardwareRevisionsModule,
    OnboardingAssetsModule,
  ],
  controllers: [LabelStudioController],
  providers: [LabelStudioRepository, LabelStudioService],
  exports: [LabelStudioService, LabelStudioRepository],
})
export class LabelStudioModule {}
