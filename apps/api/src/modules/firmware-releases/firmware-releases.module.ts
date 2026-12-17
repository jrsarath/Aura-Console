import { Global, Module } from '@nestjs/common';
import { FirmwareReleasesController } from './firmware-releases.controller';
import { FirmwareReleasesRepository } from './firmware-releases.repository';
import { FirmwareReleasesService } from './firmware-releases.service';

@Global()
@Module({
  controllers: [FirmwareReleasesController],
  providers: [FirmwareReleasesRepository, FirmwareReleasesService],
  exports: [FirmwareReleasesRepository, FirmwareReleasesService],
})
export class FirmwareReleasesModule {}
