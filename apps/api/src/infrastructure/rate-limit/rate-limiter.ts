import type { ApiErrorBody } from '@aura/contracts';
import type { NextFunction, Request, Response } from 'express';
import { clientIp, getRequestContext } from '@/common/http/request-context';

export interface RateLimitPolicy {
  readonly name: string;
  readonly limit: number;
  readonly windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export const FIXED_RATE_LIMITS = {
  loginIp: { name: 'login-ip', limit: 30, windowMs: 15 * 60_000 },
  loginIpEmail: { name: 'login-ip-email', limit: 10, windowMs: 15 * 60_000 },
  signingSign: { name: 'signing-sign', limit: 20, windowMs: 60_000 },
  otaResult: { name: 'ota-result', limit: 60, windowMs: 60_000 },
  diagnostics: { name: 'diagnostics', limit: 60, windowMs: 60_000 },
  agentJobReport: { name: 'agent-job-report', limit: 60, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitPolicy>;

export interface RateLimiterStore {
  consume(policy: RateLimitPolicy, key: string): RateLimitDecision;
  reset(): void;
}

export class InMemorySlidingWindowRateLimiter implements RateLimiterStore {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  consume(policy: RateLimitPolicy, key: string): RateLimitDecision {
    if (policy.limit <= 0) {
      return { allowed: true, limit: 0, remaining: 0, retryAfterSeconds: 0 };
    }

    const currentMs = this.now();
    const cutoff = currentMs - policy.windowMs;
    const bucketKey = `${policy.name}:${key}`;
    const timestamps = this.buckets.get(bucketKey) ?? [];

    let firstValid = 0;
    while (firstValid < timestamps.length && timestamps[firstValid]! <= cutoff) {
      firstValid += 1;
    }
    if (firstValid > 0) {
      timestamps.splice(0, firstValid);
    }

    if (timestamps.length >= policy.limit) {
      const oldest = timestamps[0]!;
      const retryAfterMs = Math.max(1_000, oldest + policy.windowMs - currentMs);
      this.buckets.set(bucketKey, timestamps);
      return {
        allowed: false,
        limit: policy.limit,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
      };
    }

    timestamps.push(currentMs);
    this.buckets.set(bucketKey, timestamps);

    return {
      allowed: true,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const RATE_LIMITER = Symbol('RATE_LIMITER');

export function createPrefixRateLimitMiddleware(
  limiter: RateLimiterStore,
  policy: RateLimitPolicy,
  keyFn: (req: Request) => string = clientIp,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (policy.limit <= 0) {
      next();
      return;
    }

    const decision = limiter.consume(policy, keyFn(req));
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));

    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      const requestId = getRequestContext()?.requestId;
      const body: ApiErrorBody = {
        statusCode: 429,
        error: 'Too Many Requests',
        code: 'RATE_LIMITED',
        message: 'Rate limit exceeded. Please retry later.',
        ...(requestId ? { requestId } : {}),
      };
      res.status(429).json(body);
      return;
    }

    next();
  };
}
