import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import FirmwareController from '@modules/firmware/firmware.controller';
import FirmwareInventoryService from '@modules/firmware/firmware-inventory.service';
import LogsModule from '@modules/logs/logs.module';

@Module({
  imports: [AuditModule, LogsModule],
  controllers: [FirmwareController],
  providers: [FirmwareInventoryService],
  exports: [FirmwareInventoryService],
})
export class FirmwareModule {}

export default FirmwareModule;
