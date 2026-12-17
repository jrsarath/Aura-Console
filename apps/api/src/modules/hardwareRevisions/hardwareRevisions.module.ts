import { Global, Module } from '@nestjs/common';
import { HardwareRevisionsController } from './hardwareRevisions.controller';
import { HardwareRevisionsRepository } from './hardwareRevisions.repository';
import { HardwareRevisionsService } from './hardwareRevisions.service';

@Global()
@Module({
  controllers: [HardwareRevisionsController],
  providers: [HardwareRevisionsRepository, HardwareRevisionsService],
  exports: [HardwareRevisionsRepository, HardwareRevisionsService],
})
export class HardwareRevisionsModule {}
