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
import {
  CreateCommissioningSessionDto,
  ListCommissioningSessionsQueryDto,
  ReconcileCommissioningSessionDto,
  RecordCommissioningResultDto,
} from './commissioning.dto';
import { CommissioningService } from './commissioning.service';

@ApiTags('commissioning')
@Controller('api/admin')
export class CommissioningController {
  constructor(private readonly service: CommissioningService) {}

  @Get('matter-controllers')
  @RequireCapability('matter-controllers:read')
  listControllers() {
    return { items: this.service.listControllers() };
  }

  @Get('matter-fabrics')
  @RequireCapability('matter-fabrics:read')
  async listFabrics() {
    const items = await this.service.listFabrics();
    return { items };
  }

  @Get('commissioning-sessions/eligibility/:deviceId')
  @RequireCapability('commissioning-sessions:read')
  checkEligibility(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    return this.service.checkEligibility(deviceId);
  }

  @Get('commissioning-sessions')
  @RequireCapability('commissioning-sessions:read')
  async listSessions(@Query() query: ListCommissioningSessionsQueryDto) {
    const items = await this.service.listSessions(query);
    return { items };
  }

  @Post('commissioning-sessions')
  @RequireCapability('commissioning-sessions:write')
  @HttpCode(HttpStatus.CREATED)
  createSession(@Body() body: CreateCommissioningSessionDto) {
    return this.service.createSession(body);
  }

  @Get('commissioning-sessions/:id')
  @RequireCapability('commissioning-sessions:read')
  getSession(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getSessionById(id);
  }

  @Get('commissioning-sessions/:id/attempts')
  @RequireCapability('commissioning-sessions:read')
  async listAttempts(@Param('id', new ParseUUIDPipe()) id: string) {
    const items = await this.service.listAttempts(id);
    return { items };
  }

  @Post('commissioning-sessions/:id/start')
  @RequireCapability('commissioning-sessions:write')
  @HttpCode(HttpStatus.OK)
  start(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.start(id);
  }

  @Post('commissioning-sessions/:id/result')
  @RequireCapability('commissioning-sessions:write')
  @HttpCode(HttpStatus.OK)
  recordResult(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: RecordCommissioningResultDto,
  ) {
    return this.service.recordResult(id, body);
  }

  @Post('commissioning-sessions/:id/reconcile')
  @RequireCapability('commissioning-sessions:reconcile')
  @HttpCode(HttpStatus.OK)
  reconcile(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReconcileCommissioningSessionDto,
  ) {
    return this.service.reconcile(id, body);
  }

  @Post('commissioning-sessions/:id/cancel')
  @RequireCapability('commissioning-sessions:write')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.cancel(id);
  }

  @Post('commissioning-sessions/:id/retry')
  @RequireCapability('commissioning-sessions:write')
  @HttpCode(HttpStatus.OK)
  retry(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.retry(id);
  }
}
