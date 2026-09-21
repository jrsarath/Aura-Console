import { NextFunction, Request, Response } from 'express';
import { SlidingWindowRateLimiter } from '@utils/rate-limit';
import { getClientIp, getRequestId, sanitizeLogField } from '@utils/request.util';
import { logger } from '@utils/logger';

/**
 * Path-prefix rate limiting, as an Express middleware.
 *
 * The dashboard's per-handler limits (login, signing) are Nest interceptors, because those constraints
 * belong to individual routes. Prefix-level limits cannot be: `/api/admin` and `/aura` are each served by
 * several controllers, and a limiter mounted ahead of the router covers every one of them — including
 * paths that match no route at all, which is exactly where probing traffic lands.
 *
 * Two properties of the placement matter:
 *
 * - It is mounted **after** the security headers in `configurePlatform`, so a rejection still returns
 *   helmet's headers rather than a bare JSON body.
 * - Limits are **per process** and keyed by client IP. The IP is only meaningful when `TRUST_PROXY`
 *   matches the real topology: behind a proxy that is not declared, every device shares the proxy's
 *   address and the fleet collectively consumes one budget. `configureSecuritySettings` warns about that
 *   at start-up in production.
 */
export interface RateLimitMiddlewareOptions {
  limiter: SlidingWindowRateLimiter;
  /** Short identifier used in log lines and error responses, e.g. `admin-api`. */
  name: string;
  /** Rate-limit key; defaults to the client IP. */
  key?: (req: Request) => string;
  message?: string;
}

export const rateLimitMiddleware = ({ limiter, name, key = getClientIp, message }: RateLimitMiddlewareOptions) => {
  const DEFAULT_MESSAGE = 'Too many requests. Please slow down.';

  return (req: Request, res: Response, next: NextFunction): void => {
    const keyValue = key(req);
    const result = limiter.check(keyValue);

    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (result.allowed) {
      next();
      return;
    }

    const retryAfterSeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));

    // A rejection is a security signal, so it is logged with enough context to tell a misconfigured fleet
    // apart from an attack. Both fields are attacker-influenced, so both are flattened to a single line
    // before they reach the log.
    logger.warn(
      `[rate-limit:${name}] ${req.method} ${sanitizeLogField(req.originalUrl, 200)} >> 429 >> key=${sanitizeLogField(keyValue, 128)} >> limit=${
        result.limit
      } >> retryAfter=${retryAfterSeconds}s`,
    );

    // Responded to directly rather than thrown: this runs outside Nest's lifecycle, where an exception
    // would reach Express's default handler instead of the application's error filter.
    const requestId = getRequestId(req);
    res.status(429).json({
      message: message ?? DEFAULT_MESSAGE,
      ...(requestId ? { requestId } : {}),
    });
  };
};

export default rateLimitMiddleware;
