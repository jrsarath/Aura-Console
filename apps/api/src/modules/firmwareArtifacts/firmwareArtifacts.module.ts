import { Global, Module } from '@nestjs/common';
import { FirmwareArtifactsController } from './firmwareArtifacts.controller';
import { FirmwareArtifactsRepository } from './firmwareArtifacts.repository';
import { FirmwareArtifactsService } from './firmwareArtifacts.service';

@Global()
@Module({
  controllers: [FirmwareArtifactsController],
  providers: [FirmwareArtifactsRepository, FirmwareArtifactsService],
  exports: [FirmwareArtifactsRepository, FirmwareArtifactsService],
})
export class FirmwareArtifactsModule {}
