import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from '@nestjs/common';
import { RequireCapability, type AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  CreateAgentCredentialDto,
  ListAgentCredentialsQueryDto,
  RotateAgentCredentialDto,
} from './agent-credentials.dto';
import { AgentCredentialsService } from './agent-credentials.service';

@Controller('api/admin/agent-credentials')
export class AgentCredentialsController {
  constructor(private readonly agentCredentialsService: AgentCredentialsService) {}

  @Get('policy')
  @RequireCapability('agent-credentials:read')
  getPolicy() {
    return this.agentCredentialsService.getPolicy();
  }

  @Get()
  @RequireCapability('agent-credentials:read')
  async list(@Query() query: ListAgentCredentialsQueryDto) {
    return this.agentCredentialsService.list({
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Get(':id')
  @RequireCapability('agent-credentials:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    const cred = await this.agentCredentialsService.findById(id);
    if (!cred) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    return cred;
  }

  @Post()
  @RequireCapability('agent-credentials:write')
  async create(@Body() body: CreateAgentCredentialDto, @Req() req: AdminAuthenticatedRequest) {
    return this.agentCredentialsService.create(body, req.operator?.email ?? null);
  }

  @Post(':id/rotate')
  @HttpCode(200)
  @RequireCapability('agent-credentials:write')
  async rotate(@Param('id') id: string, @Body() body: RotateAgentCredentialDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    return this.agentCredentialsService.rotate(id, body.expiresInDays);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  @RequireCapability('agent-credentials:write')
  async revoke(@Param('id') id: string, @Req() req: AdminAuthenticatedRequest) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    return this.agentCredentialsService.revoke(id, req.operator?.email ?? null);
  }
}
