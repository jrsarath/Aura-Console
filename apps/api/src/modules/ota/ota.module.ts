import { Module } from '@nestjs/common';
import OTAController from '@modules/ota/ota.controller';
import OTAService from '@modules/ota/ota.service';

@Module({
  controllers: [OTAController],
  providers: [OTAService],
  exports: [OTAService],
})
export class OtaModule {}

export default OtaModule;
