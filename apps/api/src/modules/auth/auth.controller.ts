import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseInterceptors } from '@nestjs/common';
import { Request, Response } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import { Auth } from '@common/decorators/auth.decorator';
import { RateLimit } from '@common/guards/rate-limit.guard';
import { byIp, byIpAndAccount, enforceRateLimit, loginAccountLimiter, loginIpLimiter } from '@common/rate-limit';
import { AuthenticatedUser, SessionContext } from '@common/interfaces/auth.interface';
import AuthService from '@modules/auth/auth.service';
import AuditService from '@modules/audit/audit.service';
import { ChangePasswordDto, LoginDto } from '@modules/auth/auth.dto';
import { clearSessionCookies, setSessionCookies } from '@modules/auth/session.middleware';
import { getClientIp, getUserAgent } from '@utils/request.util';
import type { Capability } from '@aura/contracts';

/**
 * Session endpoints.
 *
 * Successful logins are audited as well as failures, and the pair is what makes "who had access to
 * sign firmware, and when" answerable after the fact.
 *
 * Rate limiting stays on two axes, in the original order: the source IP is charged *before* the body is
 * validated so malformed floods are cheap to reject, while the account is charged *after* validation so
 * a typo does not consume the account's budget.
 */
@Controller('api/admin/auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly auditService: AuditService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(RateLimit({ limiter: loginIpLimiter, key: byIp }))
  public async login(@Body() body: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { email, password } = body;

    // Charged here, not as an interceptor: the body has been validated by the global pipe at this
    // point, which is what keeps validation failures out of the account's budget.
    enforceRateLimit({ limiter: loginAccountLimiter, key: byIpAndAccount }, req, res);

    try {
      const session = await this.authService.login({
        email,
        password,
        ip: getClientIp(req),
        userAgent: getUserAgent(req),
      });

      setSessionCookies(res, session);

      // A successful sign-in clears the per-account counter so earlier typos do not count against
      // the operator for the rest of the window.
      loginAccountLimiter.reset(byIpAndAccount(req));

      await this.auditService.record({
        action: 'auth.login.success',
        ...this.auditService.context(req, { id: session.user.id, email: session.user.email }),
      });

      return {
        user: session.user,
        capabilities: session.capabilities,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt.toISOString(),
        absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
      };
    } catch (error) {
      const status = Number((error as HttpException)?.status);
      const locked = status === 429;

      await this.auditService.record({
        action: locked ? 'auth.login.locked' : 'auth.login.failure',
        result: 'failure',
        ...this.auditService.context(req, { email }),
        metadata: { status },
      });

      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const auth = (req as Request & { auth?: { session: SessionContext } }).auth;

    if (auth) {
      await this.authService.revokeSession(auth.session.id);
      await this.auditService.record({ action: 'auth.logout', ...this.auditService.context(req) });
    }

    clearSessionCookies(res);
  }

  /**
   * Current identity for the SPA on load. The CSRF token is intentionally absent: the server stores
   * only its digest, and the client reads the companion cookie to echo it back in a header.
   */
  @Get('session')
  public session(
    @Req() req: Request,
    @Auth('user') user: AuthenticatedUser | undefined,
    @Auth('capabilities') capabilities: readonly Capability[] | undefined,
    @Auth('session') session: SessionContext | undefined,
  ) {
    if (!user || !session) throw new HttpException(401, 'Authentication required');

    return {
      user,
      capabilities,
      session: {
        expiresAt: session.expiresAt.toISOString(),
        absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
      },
    };
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async changePassword(
    @Body() body: ChangePasswordDto,
    @Req() req: Request,
    @Auth('user') user: AuthenticatedUser | undefined,
    @Auth('session') session: SessionContext | undefined,
  ): Promise<void> {
    if (!user || !session) throw new HttpException(401, 'Authentication required');

    const { currentPassword, newPassword } = body;

    await this.authService.changePassword(user.id, currentPassword, newPassword, session.id);

    await this.auditService.record({ action: 'auth.password.change', ...this.auditService.context(req) });
  }
}

export default AuthController;
