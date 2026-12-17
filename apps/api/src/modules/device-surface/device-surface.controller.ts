import { Body, Controller, NotImplementedException, Post } from '@nestjs/common';
import { OtaResultStubDto } from './device-surface.dto';

/**
 * Surface 5 — Device-Facing Surface (Spec §1.3, §4.1).
 */
@Controller('aura')
export class DeviceSurfaceController {
  @Post('ota-result')
  reportOtaResult(@Body() _body: OtaResultStubDto): never {
    throw new NotImplementedException('OTA result ingestion is scheduled for Phase 3');
  }
}
