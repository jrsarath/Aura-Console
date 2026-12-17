import { Global, Module } from '@nestjs/common';
import { ManufacturingProfilesController } from './manufacturing-profiles.controller';
import { ManufacturingProfilesRepository } from './manufacturing-profiles.repository';
import { ManufacturingProfilesService } from './manufacturing-profiles.service';

@Global()
@Module({
  controllers: [ManufacturingProfilesController],
  providers: [ManufacturingProfilesRepository, ManufacturingProfilesService],
  exports: [ManufacturingProfilesRepository, ManufacturingProfilesService],
})
export class ManufacturingProfilesModule {}
