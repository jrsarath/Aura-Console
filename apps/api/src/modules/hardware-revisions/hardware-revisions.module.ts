import { Global, Module } from '@nestjs/common';
import { HardwareRevisionsController } from './hardware-revisions.controller';
import { HardwareRevisionsRepository } from './hardware-revisions.repository';
import { HardwareRevisionsService } from './hardware-revisions.service';

@Global()
@Module({
  controllers: [HardwareRevisionsController],
  providers: [HardwareRevisionsRepository, HardwareRevisionsService],
  exports: [HardwareRevisionsRepository, HardwareRevisionsService],
})
export class HardwareRevisionsModule {}
