/**
 * In-memory sliding-window rate limiter.
 *
 * Deliberately dependency-free. It is per-process: `ecosystem.config.js` runs PM2 in cluster mode
 * with two instances, so the effective limit is up to 2× what is configured and not shared across
 * workers. That is an accepted trade-off for an internal tool; a Redis-backed store would be the
 * upgrade if the instance count grows. See docs/webui-design.md §3.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Milliseconds until the next request would be allowed. Zero when allowed. */
  retryAfterMs: number;
}

export interface RateLimiterOptions {
  /** Maximum number of events permitted inside the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Upper bound on distinct keys retained, to keep memory bounded under key churn. */
  maxKeys?: number;
}

const DEFAULT_MAX_KEYS = 10_000;

export class SlidingWindowRateLimiter {
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly hits = new Map<string, number[]>();

  constructor({ limit, windowMs, maxKeys = DEFAULT_MAX_KEYS }: RateLimiterOptions) {
    if (!Number.isFinite(limit) || limit < 1) throw new Error('rate limiter: limit must be >= 1');
    if (!Number.isFinite(windowMs) || windowMs < 1) throw new Error('rate limiter: windowMs must be >= 1');

    this.limit = Math.floor(limit);
    this.windowMs = Math.floor(windowMs);
    this.maxKeys = Math.max(1, Math.floor(maxKeys));
  }

  /**
   * Records an event for `key` and reports whether it is within budget.
   * A rejected event is not recorded, so a client that keeps hammering is not punished indefinitely
   * after it backs off.
   */
  check(key: string, now: number = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const existing = this.hits.get(key);
    const recent = existing ? existing.filter(timestamp => timestamp > cutoff) : [];

    if (recent.length >= this.limit) {
      const oldest = recent[0];
      this.hits.set(key, recent);
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterMs: Math.max(1, oldest + this.windowMs - now),
      };
    }

    recent.push(now);
    this.hits.set(key, recent);
    this.pruneIfNeeded(cutoff);

    return { allowed: true, limit: this.limit, remaining: this.limit - recent.length, retryAfterMs: 0 };
  }

  /** Inspects the budget for `key` without recording an event. */
  peek(key: string, now: number = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) || []).filter(timestamp => timestamp > cutoff);
    const remaining = Math.max(0, this.limit - recent.length);

    return {
      allowed: recent.length < this.limit,
      limit: this.limit,
      remaining,
      retryAfterMs: remaining === 0 ? Math.max(1, recent[0] + this.windowMs - now) : 0,
    };
  }

  /** Clears one key (e.g. after a successful login) or the whole store when called with no argument. */
  reset(key?: string): void {
    if (key === undefined) {
      this.hits.clear();
      return;
    }
    this.hits.delete(key);
  }

  get size(): number {
    return this.hits.size;
  }

  /**
   * Drops stale keys when the store grows past `maxKeys`. Expired keys go first; if that is not
   * enough, the oldest-touched keys are evicted. This bounds memory under key churn (e.g. an
   * attacker rotating source IPs).
   */
  private pruneIfNeeded(cutoff: number): void {
    if (this.hits.size <= this.maxKeys) return;

    for (const [key, timestamps] of this.hits) {
      const recent = timestamps.filter(timestamp => timestamp > cutoff);
      if (recent.length === 0) this.hits.delete(key);
      else this.hits.set(key, recent);
    }

    while (this.hits.size > this.maxKeys) {
      const oldestKey = this.hits.keys().next();
      if (oldestKey.done) break;
      this.hits.delete(oldestKey.value);
    }
  }
}

/**
 * Exponential lockout used for repeated credential failures on a single account.
 * Attempt 1 -> base, 2 -> base*2, 3 -> base*4 ... capped at maxMs.
 */
export const lockoutDurationMs = (failedAttempts: number, baseMs = 60_000, maxMs = 15 * 60_000): number => {
  if (failedAttempts <= 0) return 0;
  const exponent = Math.min(failedAttempts - 1, 8);
  return Math.min(baseMs * 2 ** exponent, maxMs);
};
