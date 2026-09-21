import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import HardwareRevisionsController from '@modules/hardware-revisions/hardware-revisions.controller';
import HardwareRevisionsService from '@modules/hardware-revisions/hardware-revisions.service';

@Module({
  imports: [AuditModule],
  controllers: [HardwareRevisionsController],
  providers: [HardwareRevisionsService],
  exports: [HardwareRevisionsService],
})
export class HardwareRevisionsModule {}

export default HardwareRevisionsModule;
