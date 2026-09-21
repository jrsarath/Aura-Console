import { Request, Response } from 'express';
import { RATE_LIMIT_ADMIN_PER_MINUTE, RATE_LIMIT_DEVICE_PER_MINUTE } from '@config';
import { AuthenticatedRequest } from '@common/interfaces/auth.interface';
import { HttpException } from '@common/exceptions/http.exception';
import { SlidingWindowRateLimiter } from '@utils/rate-limit';
import { getClientIp } from '@utils/request.util';

/**
 * Rate limiting for the admin API and for the device-facing OTA endpoints.
 *
 * Limits are per process (see docs/webui-design.md §3). Login is limited on two axes: by source IP to
 * blunt distributed guessing, and by IP+account to bound damage to a single credential. The login path
 * is the expensive one — each attempt costs a ~128 MiB scrypt derivation — so it is limited far more
 * tightly than ordinary reads.
 *
 * A rejected request is not counted, so a client that backs off is not penalised for the retries it
 * already made.
 *
 * `adminApiLimiter` and `deviceApiLimiter` are mounted on their path prefixes by `configurePlatform`, so
 * they cover every route under `/api/admin` and `/aura` — including unmatched paths. The limiters here
 * are the only two that may be disabled (limit 0 means "do not mount").
 */

const FIFTEEN_MINUTES = 15 * 60_000;
const ONE_MINUTE = 60_000;

export const loginIpLimiter = new SlidingWindowRateLimiter({ limit: 30, windowMs: FIFTEEN_MINUTES });
export const loginAccountLimiter = new SlidingWindowRateLimiter({ limit: 10, windowMs: FIFTEEN_MINUTES });

/** Every dashboard request, keyed by client IP. */
export const adminApiLimiter = new SlidingWindowRateLimiter({ limit: RATE_LIMIT_ADMIN_PER_MINUTE, windowMs: ONE_MINUTE });

/**
 * Every `/aura` request, keyed by client IP. Mounted only when `RATE_LIMIT_DEVICE_PER_MINUTE` is set to a
 * positive number; the default is deliberately loose so a NAT'd fleet is never throttled.
 */
export const deviceApiLimiter = new SlidingWindowRateLimiter({ limit: RATE_LIMIT_DEVICE_PER_MINUTE, windowMs: ONE_MINUTE });

export const signingLimiter = new SlidingWindowRateLimiter({ limit: 20, windowMs: ONE_MINUTE });

const ALL_LIMITERS = [loginIpLimiter, loginAccountLimiter, adminApiLimiter, deviceApiLimiter, signingLimiter];

/** Test seam: clears every limiter's state. */
export const resetAllLimiters = (): void => {
  ALL_LIMITERS.forEach(limiter => limiter.reset());
};

export const byIp = (req: Request): string => getClientIp(req);

export const byAuthenticatedUser = (req: Request): string => {
  const auth = (req as AuthenticatedRequest).auth;
  if (auth) return `user:${auth.user.id}`;
  return `ip:${getClientIp(req)}`;
};

/** IP + submitted email, so one account cannot be attacked from a shared NAT address for free. */
export const byIpAndAccount = (req: Request): string => {
  const body = req.body as { email?: unknown } | undefined;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : 'unknown';
  return `${getClientIp(req)}|${email}`;
};

/** Convenience for the login controller: the key used to throttle a single account. */
export const accountRateLimitKey = (req: Request): string => byIpAndAccount(req);

/**
 * Charges one request against a limiter and throws 429 when the budget is exhausted.
 *
 * Exists for the login path, where the account limiter must run **after** body validation. Older code
 * could express that by ordering middleware; with Nest's lifecycle (guards → interceptors → pipes →
 * handler) the only way to keep "an invalid body does not consume account budget" is to charge it
 * inside the handler, once the pipe has accepted the request.
 */
export const enforceRateLimit = ({ limiter, key, message }: RateLimitCheck, req: Request, res: Response): void => {
  const result = limiter.check(key(req));

  res.setHeader('X-RateLimit-Limit', String(result.limit));
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));

  if (!result.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
    throw new HttpException(429, message ?? 'Too many requests. Please slow down.');
  }
};

export interface RateLimitCheck {
  limiter: SlidingWindowRateLimiter;
  key: (req: Request) => string;
  message?: string;
}
