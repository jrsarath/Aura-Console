import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability } from '@/common/auth/rbac';
import { ManufacturingCredentialsService } from './manufacturing-credentials.service';

@ApiTags('manufacturing-credentials')
@Controller('api/admin/manufacturing-credentials')
export class ManufacturingCredentialsController {
  constructor(private readonly service: ManufacturingCredentialsService) {}

  @Get('profiles')
  @RequireCapability('manufacturing-credentials:read')
  listProfiles() {
    return { items: this.service.listProfiles() };
  }

  @Get(':deviceId')
  @RequireCapability('manufacturing-credentials:read')
  getCurrent(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    return this.service.getCurrentForDevice(deviceId);
  }

  @Get(':deviceId/history')
  @RequireCapability('manufacturing-credentials:read')
  async getHistory(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    const items = await this.service.getHistoryForDevice(deviceId);
    return { items };
  }
}
