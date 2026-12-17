import { Global, Module } from '@nestjs/common';
import { FirmwareReleasesController } from './firmwareReleases.controller';
import { FirmwareReleasesRepository } from './firmwareReleases.repository';
import { FirmwareReleasesService } from './firmwareReleases.service';

@Global()
@Module({
  controllers: [FirmwareReleasesController],
  providers: [FirmwareReleasesRepository, FirmwareReleasesService],
  exports: [FirmwareReleasesRepository, FirmwareReleasesService],
})
export class FirmwareReleasesModule {}
