import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability } from '@/common/auth/rbac';
import { CreateOperatorNoteDto, FleetHealthQueryDto } from './diagnostics.dto';
import { DiagnosticsService } from './diagnostics.service';

@ApiTags('diagnostics')
@Controller('api/admin/diagnostics')
export class DiagnosticsController {
  constructor(private readonly service: DiagnosticsService) {}

  @Get('fleet')
  @RequireCapability('diagnostics:read')
  getFleet(@Query() query: FleetHealthQueryDto) {
    return this.service.getFleetHealth(query);
  }

  @Get('devices/:deviceId')
  @RequireCapability('diagnostics:read')
  getDevice(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    return this.service.getDeviceDiagnostics(deviceId);
  }

  @Post('devices/:deviceId/events')
  @RequireCapability('diagnostics:write')
  @HttpCode(HttpStatus.CREATED)
  addOperatorNote(
    @Param('deviceId', new ParseUUIDPipe()) deviceId: string,
    @Body() body: CreateOperatorNoteDto,
  ) {
    return this.service.addOperatorNote(deviceId, body);
  }
}
