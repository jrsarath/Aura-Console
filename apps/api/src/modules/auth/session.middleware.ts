import { Injectable, NestMiddleware } from '@nestjs/common';
import { CookieOptions, NextFunction, Request, Response } from 'express';
import { ADMIN_ALLOWED_ORIGINS, COOKIE_DOMAIN, COOKIE_SECURE } from '@config';
import { HttpException } from '@common/exceptions/http.exception';
import { AuthenticatedRequest } from '@common/interfaces/auth.interface';
import AuthService from '@modules/auth/auth.service';
import { matchesTokenHash } from '@utils/token.util';

/**
 * Resolves the session cookie declared earlier in the pipeline and attaches `req.auth`.
 *
 * Deliberately not an Express `cookie-parser`-shaped helper: the cookies have already been parsed by
 * `cookieParser()` in the platform adapter, so this only decides whether the presented token is real.
 * Rejects with 401 when the cookie is absent, expired, revoked, or belongs to a disabled account — and
 * clears the stale cookies so the browser stops presenting them.
 *
 * Runs as middleware (rather than a guard) for two reasons: unregistered paths under `/api/admin` must
 * answer 401 exactly like registered ones, and `requireCsrf` needs the resolved session before the
 * router is consulted.
 */
@Injectable()
export class SessionMiddleware implements NestMiddleware {
  constructor(private readonly authService: AuthService) {}

  public async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const token = (req.cookies ?? {})[SESSION_COOKIE_NAME];
      const resolved = typeof token === 'string' && token.length > 0 ? await this.authService.resolveSession(token) : null;

      if (!resolved) {
        clearSessionCookies(res);
        next(new HttpException(401, 'Authentication required'));
        return;
      }

      (req as AuthenticatedRequest).auth = {
        user: resolved.user,
        session: {
          id: resolved.sessionId,
          userId: resolved.user.id,
          csrfTokenHash: resolved.csrfTokenHash,
          expiresAt: resolved.expiresAt,
          absoluteExpiresAt: resolved.absoluteExpiresAt,
        },
        capabilities: resolved.capabilities,
      };

      next();
    } catch (error) {
      next(error);
    }
  }
}

/**
 * Session, CSRF and cookie policy for the admin API.
 *
 * Defence in depth for state-changing requests:
 *  1. `SameSite=Strict` means the browser will not attach the session cookie to a cross-site request.
 *  2. A double-submit token is required in a custom header. A cross-site attacker cannot read the
 *     token, and cannot set a custom header without a CORS preflight the server would refuse.
 *  3. The token is bound to the session row (`csrfTokenHash`), so a sibling-origin attacker who can
 *     plant a cookie still cannot satisfy the check.
 *  4. `Origin`, when present, must match the request host or an explicit allowlist entry.
 */

export const SESSION_COOKIE_NAME = 'aura_session';
export const CSRF_COOKIE_NAME = 'aura_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const baseCookieOptions = (): CookieOptions => ({
  secure: COOKIE_SECURE,
  sameSite: 'strict',
  path: '/',
  ...(COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : {}),
});

/** Session cookie: unreadable from JavaScript, so XSS cannot exfiltrate it. */
export const sessionCookieOptions = (expiresAt?: Date): CookieOptions => ({
  ...baseCookieOptions(),
  httpOnly: true,
  ...(expiresAt ? { expires: expiresAt } : {}),
});

/** CSRF cookie: must be readable by the SPA so it can echo the value in the header. */
export const csrfCookieOptions = (expiresAt?: Date): CookieOptions => ({
  ...baseCookieOptions(),
  httpOnly: false,
  ...(expiresAt ? { expires: expiresAt } : {}),
});

export const setSessionCookies = (res: Response, session: { token: string; csrfToken: string; expiresAt: Date }): void => {
  res.cookie(SESSION_COOKIE_NAME, session.token, sessionCookieOptions(session.expiresAt));
  res.cookie(CSRF_COOKIE_NAME, session.csrfToken, csrfCookieOptions(session.expiresAt));
};

export const clearSessionCookies = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
  res.clearCookie(CSRF_COOKIE_NAME, csrfCookieOptions());
};

/**
 * Same-origin by default. `Origin` is absent for some same-origin navigations and for non-browser
 * clients; that is acceptable because the double-submit header is still required, and a cross-site
 * attacker cannot set it.
 */
const isAllowedOrigin = (req: Request): boolean => {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin.length === 0) return true;

  if (ADMIN_ALLOWED_ORIGINS.includes(origin)) return true;

  const host = req.headers.host;
  if (!host) return false;

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host === host;
  } catch {
    return false;
  }
};

/**
 * Enforces the CSRF rules described above. Must run after `SessionMiddleware`, because the expected
 * token is bound to the resolved session.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  public use(req: Request, res: Response, next: NextFunction): void {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const auth = (req as AuthenticatedRequest).auth;
    if (!auth) {
      next(new HttpException(401, 'Authentication required'));
      return;
    }

    if (!isAllowedOrigin(req)) {
      next(new HttpException(403, 'Request origin is not allowed'));
      return;
    }

    const headerValue = req.headers[CSRF_HEADER_NAME];
    const presented = Array.isArray(headerValue) ? headerValue[0] : headerValue;

    if (typeof presented !== 'string' || presented.length === 0) {
      next(new HttpException(403, 'Missing CSRF token'));
      return;
    }

    if (!matchesTokenHash(presented, auth.session.csrfTokenHash)) {
      next(new HttpException(403, 'Invalid CSRF token'));
      return;
    }

    next();
  }
}

/** Operator data must not be cached by shared proxies or the browser back/forward cache. */
@Injectable()
export class NoStoreMiddleware implements NestMiddleware {
  public use(_req: Request, res: Response, next: NextFunction): void {
    res.setHeader('Cache-Control', 'no-store');
    next();
  }
}
