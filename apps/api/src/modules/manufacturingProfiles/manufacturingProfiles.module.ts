import { Global, Module } from '@nestjs/common';
import { ManufacturingProfilesController } from './manufacturingProfiles.controller';
import { ManufacturingProfilesRepository } from './manufacturingProfiles.repository';
import { ManufacturingProfilesService } from './manufacturingProfiles.service';

@Global()
@Module({
  controllers: [ManufacturingProfilesController],
  providers: [ManufacturingProfilesRepository, ManufacturingProfilesService],
  exports: [ManufacturingProfilesRepository, ManufacturingProfilesService],
})
export class ManufacturingProfilesModule {}
