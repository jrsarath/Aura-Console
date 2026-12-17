import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiException } from '@/common/errors/api-exception';
import { FIXED_RATE_LIMITS, RATE_LIMITER, type RateLimiterStore } from '@/infrastructure/rate-limit/rate-limiter';
import type { AgentAuthenticatedRequest } from '@/modules/agent-credentials/agent-auth.middleware';
import { ProvisioningJobsService } from '@/modules/provisioning-jobs/provisioning-jobs.service';
import { ClaimNextJobDto, ReportJobFailureDto, ReportJobResultDto } from './agent-provisioning.dto';

@ApiTags('agent-provisioning')
@Controller('api/agent/provisioning-jobs')
export class AgentProvisioningController {
  constructor(
    private readonly provisioningJobsService: ProvisioningJobsService,
    @Inject(RATE_LIMITER) private readonly rateLimiter: RateLimiterStore,
  ) {}

  private requireAgentId(req: AgentAuthenticatedRequest): string {
    const agentId = req.agent?.agentId;
    if (!agentId) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Agent bearer authentication required',
      );
    }
    return agentId;
  }

  private enforceReportRateLimit(agentId: string): void {
    const result = this.rateLimiter.consume(FIXED_RATE_LIMITS.agentJobReport, agentId);
    if (!result.allowed) {
      throw new ApiException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        'Agent result/failure report rate limit exceeded',
      );
    }
  }

  @Post('claim')
  @HttpCode(HttpStatus.OK)
  claimNext(@Req() req: AgentAuthenticatedRequest, @Body() body: ClaimNextJobDto) {
    const agentId = this.requireAgentId(req);
    return this.provisioningJobsService.claimNext(agentId, body.providerId);
  }

  @Post(':id/claim')
  @HttpCode(HttpStatus.OK)
  claimById(
    @Req() req: AgentAuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    const agentId = this.requireAgentId(req);
    return this.provisioningJobsService.claimById(id, agentId);
  }

  /** ★19 Read-only specification preview for `aura-manufacturing-agent --dry-run`. */
  @Get(':id/plan')
  getPlan(
    @Req() req: AgentAuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    this.requireAgentId(req);
    return this.provisioningJobsService.getPlan(id);
  }

  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  start(
    @Req() req: AgentAuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    const agentId = this.requireAgentId(req);
    return this.provisioningJobsService.start(id, agentId);
  }

  @Post(':id/result')
  @HttpCode(HttpStatus.OK)
  async reportResult(
    @Req() req: AgentAuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReportJobResultDto,
  ) {
    const agentId = this.requireAgentId(req);
    this.enforceReportRateLimit(agentId);
    return this.provisioningJobsService.reportResult(id, agentId, {
      provider: body.provider,
      hardwareIdentity: body.hardwareIdentity,
      manufacturing: body.manufacturing
        ? {
            ...body.manufacturing,
            preWriteIdentity: body.manufacturing.preWriteIdentity
              ? {
                  macAddress: body.manufacturing.preWriteIdentity.macAddress ?? null,
                  efuseId: body.manufacturing.preWriteIdentity.efuseId ?? null,
                }
              : null,
            postWriteIdentity: body.manufacturing.postWriteIdentity
              ? {
                  macAddress: body.manufacturing.postWriteIdentity.macAddress ?? null,
                  efuseId: body.manufacturing.postWriteIdentity.efuseId ?? null,
                }
              : null,
          }
        : undefined,
      summary: body.summary,
    });
  }

  @Post(':id/fail')
  @HttpCode(HttpStatus.OK)
  async reportFailure(
    @Req() req: AgentAuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReportJobFailureDto,
  ) {
    const agentId = this.requireAgentId(req);
    this.enforceReportRateLimit(agentId);
    return this.provisioningJobsService.reportFailure(id, agentId, {
      errorCode: body.errorCode,
      message: body.message,
      diagnostics: body.diagnostics,
      provider: body.provider,
      manufacturing: body.manufacturing
        ? {
            ...body.manufacturing,
            preWriteIdentity: body.manufacturing.preWriteIdentity
              ? {
                  macAddress: body.manufacturing.preWriteIdentity.macAddress ?? null,
                  efuseId: body.manufacturing.preWriteIdentity.efuseId ?? null,
                }
              : null,
            postWriteIdentity: body.manufacturing.postWriteIdentity
              ? {
                  macAddress: body.manufacturing.postWriteIdentity.macAddress ?? null,
                  efuseId: body.manufacturing.postWriteIdentity.efuseId ?? null,
                }
              : null,
          }
        : undefined,
    });
  }
}
