import { Global, Module } from '@nestjs/common';
import { FirmwareArtifactsController } from './firmware-artifacts.controller';
import { FirmwareArtifactsRepository } from './firmware-artifacts.repository';
import { FirmwareArtifactsService } from './firmware-artifacts.service';

@Global()
@Module({
  controllers: [FirmwareArtifactsController],
  providers: [FirmwareArtifactsRepository, FirmwareArtifactsService],
  exports: [FirmwareArtifactsRepository, FirmwareArtifactsService],
})
export class FirmwareArtifactsModule {}
