import { Global, Module } from '@nestjs/common';
import { FirmwareFsService } from '@/infrastructure/storage/firmware-fs';
import { SigningController } from './signing.controller';
import { SigningRepository } from './signing.repository';
import { SigningService } from './signing.service';

@Global()
@Module({
  controllers: [SigningController],
  providers: [FirmwareFsService, SigningRepository, SigningService],
  exports: [FirmwareFsService, SigningRepository, SigningService],
})
export class SigningModule {}
