import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import ManufacturingProfilesController from '@modules/manufacturing-profiles/manufacturing-profiles.controller';
import ManufacturingProfilesService from '@modules/manufacturing-profiles/manufacturing-profiles.service';

@Module({
  imports: [AuditModule],
  controllers: [ManufacturingProfilesController],
  providers: [ManufacturingProfilesService],
  exports: [ManufacturingProfilesService],
})
export class ManufacturingProfilesModule {}

export default ManufacturingProfilesModule;
