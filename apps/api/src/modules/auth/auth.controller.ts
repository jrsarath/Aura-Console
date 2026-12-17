import {
  capabilitiesForRole,
  isUuid,
  type AuthSessionResponse,
  type SessionInfoDto,
} from '@aura/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import {
  AuthenticatedOnly,
  PublicAdminRoute,
  type AdminAuthenticatedRequest,
} from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import { clientIp } from '@/common/http/request-context';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import {
  FIXED_RATE_LIMITS,
  RATE_LIMITER,
  type RateLimiterStore,
} from '@/infrastructure/rate-limit/rate-limiter';
import { AuditService } from '@/modules/audit/audit.service';
import { UsersService } from '@/modules/users/users.service';
import { ChangePasswordDto, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('api/admin/auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RATE_LIMITER) private readonly rateLimiter: RateLimiterStore,
  ) {}

  private cookieBaseOptions(httpOnly: boolean): CookieOptions {
    return {
      httpOnly,
      sameSite: 'strict',
      secure: this.config.cookieSecure,
      path: '/',
      ...(this.config.cookieDomain ? { domain: this.config.cookieDomain } : {}),
    };
  }

  @Post('login')
  @HttpCode(200)
  @PublicAdminRoute()
  async login(
    @Body() body: LoginDto,
    @Req() req: AdminAuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const ip = clientIp(req);
    const normalizedEmail = body.email.trim().toLowerCase();

    const ipDecision = this.rateLimiter.consume(FIXED_RATE_LIMITS.loginIp, ip);
    if (!ipDecision.allowed) {
      res.setHeader('Retry-After', String(ipDecision.retryAfterSeconds));
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many login attempts');
    }

    const pairDecision = this.rateLimiter.consume(FIXED_RATE_LIMITS.loginIpEmail, `${ip}:${normalizedEmail}`);
    if (!pairDecision.allowed) {
      res.setHeader('Retry-After', String(pairDecision.retryAfterSeconds));
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many login attempts');
    }

    const user = await this.usersService.authenticate(normalizedEmail, body.password);
    const session = await this.authService.createSession({
      userId: user.id,
      ip,
      userAgent: req.header('user-agent') ?? '',
    });

    const maxAgeMs = this.config.sessionAbsoluteTtlHours * 3_600_000;
    res.cookie('aura_session', session.token, { ...this.cookieBaseOptions(true), maxAge: maxAgeMs });
    res.cookie('aura_csrf', session.csrfToken, { ...this.cookieBaseOptions(false), maxAge: maxAgeMs });

    await this.auditService.record({
      action: 'auth.login',
      result: 'success',
      actorType: 'user',
      actorUserId: user.id,
      actorEmail: user.email,
      targetType: 'session',
      targetId: session.id,
    });

    return {
      user,
      capabilities: capabilitiesForRole(user.role),
      session: {
        id: session.id,
        expiresAt: session.expiresAt.toISOString(),
        absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
      },
    };
  }

  @Post('logout')
  @HttpCode(204)
  @AuthenticatedOnly()
  async logout(@Req() req: AdminAuthenticatedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    const operator = req.operator!;
    await this.authService.revokeSession(operator.sessionId);

    res.clearCookie('aura_session', this.cookieBaseOptions(true));
    res.clearCookie('aura_csrf', this.cookieBaseOptions(false));

    await this.auditService.record({
      action: 'auth.logout',
      result: 'success',
      targetType: 'session',
      targetId: operator.sessionId,
    });
  }

  @Get('session')
  @AuthenticatedOnly()
  async getSession(@Req() req: AdminAuthenticatedRequest): Promise<AuthSessionResponse> {
    const operator = req.operator!;
    const user = await this.usersService.findById(operator.userId);
    if (!user) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Operator not found');
    }
    return {
      user,
      capabilities: operator.capabilities,
      session: {
        id: operator.sessionId,
        expiresAt: operator.sessionExpiresAt.toISOString(),
        absoluteExpiresAt: operator.sessionAbsoluteExpiresAt.toISOString(),
      },
    };
  }

  @Post('password')
  @HttpCode(204)
  @AuthenticatedOnly()
  async changePassword(@Body() body: ChangePasswordDto, @Req() req: AdminAuthenticatedRequest): Promise<void> {
    const operator = req.operator!;
    await this.usersService.changeOwnPassword(
      operator.userId,
      operator.sessionId,
      body.currentPassword,
      body.newPassword,
    );
  }

  @Get('sessions')
  @AuthenticatedOnly()
  async listOwnSessions(@Req() req: AdminAuthenticatedRequest): Promise<{ items: SessionInfoDto[] }> {
    const operator = req.operator!;
    const items = await this.authService.listActiveSessions(operator.userId, operator.sessionId);
    return { items };
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @AuthenticatedOnly()
  async revokeOwnSession(@Param('id') id: string, @Req() req: AdminAuthenticatedRequest): Promise<void> {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Session not found');
    }
    const operator = req.operator!;
    const revoked = await this.authService.revokeOwnedSession(operator.userId, id);
    if (!revoked) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Session not found');
    }

    await this.auditService.record({
      action: 'auth.sessionRevoke',
      result: 'success',
      targetType: 'session',
      targetId: id,
    });
  }
}
