import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequireCapability, type AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import {
  FIXED_RATE_LIMITS,
  RATE_LIMITER,
  type RateLimiterStore,
} from '@/infrastructure/rate-limit/rate-limiter';
import { AuditService } from '@/modules/audit/audit.service';
import { SignFirmwareDto, VerifyFirmwareDto } from './signing.dto';
import { SigningService } from './signing.service';

@Controller('api/admin/signing')
export class SigningController {
  constructor(
    private readonly signingService: SigningService,
    private readonly auditService: AuditService,
    @Inject(RATE_LIMITER) private readonly rateLimiter: RateLimiterStore,
  ) {}

  @Get('key')
  @RequireCapability('signing:read')
  getKey() {
    return this.signingService.getKeyInfo();
  }

  @Post('sign')
  @HttpCode(200)
  @RequireCapability('signing:sign')
  async sign(
    @Body() body: SignFirmwareDto,
    @Req() req: AdminAuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const operator = req.operator!;
    const decision = this.rateLimiter.consume(FIXED_RATE_LIMITS.signingSign, operator.userId);
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Signing rate limit exceeded');
    }

    return this.signingService.signFirmware(body.storageKey, {
      userId: operator.userId,
      email: operator.email,
    });
  }

  @Post('verify')
  @HttpCode(200)
  @RequireCapability('signing:read')
  async verify(@Body() body: VerifyFirmwareDto) {
    const state = await this.signingService.verifyDeep(body.storageKey);
    await this.auditService.record({
      action: 'firmware.verify',
      result: state.state === 'signed' ? 'success' : 'failure',
      targetType: 'firmware',
      targetId: body.storageKey,
      metadata: { state: state.state, reason: state.reason ?? null },
    });
    return state;
  }
}
