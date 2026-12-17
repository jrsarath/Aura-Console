import { describe, expect, it } from 'vitest';
import {
  FIXED_RATE_LIMITS,
  InMemorySlidingWindowRateLimiter,
} from '@/infrastructure/rate-limit/rate-limiter';

describe('InMemorySlidingWindowRateLimiter (Spec §3.6)', () => {
  it('blocks the 31st login request per IP within 15 minutes and unblocks after window slides', () => {
    let clock = 1_700_000_000_000;
    const limiter = new InMemorySlidingWindowRateLimiter(() => clock);

    for (let i = 0; i < 30; i += 1) {
      const res = limiter.consume(FIXED_RATE_LIMITS.loginIp, '203.0.113.10');
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(29 - i);
    }

    const blocked = limiter.consume(FIXED_RATE_LIMITS.loginIp, '203.0.113.10');
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(900);

    expect(limiter.consume(FIXED_RATE_LIMITS.loginIp, '203.0.113.11').allowed).toBe(true);

    clock += 15 * 60_000 + 1;
    expect(limiter.consume(FIXED_RATE_LIMITS.loginIp, '203.0.113.10').allowed).toBe(true);
  });

  it('allows unlimited requests when limit is 0 (disabled)', () => {
    const limiter = new InMemorySlidingWindowRateLimiter();
    const disabled = { name: 'admin-prefix', limit: 0, windowMs: 60_000 };
    for (let i = 0; i < 50; i += 1) {
      expect(limiter.consume(disabled, '127.0.0.1').allowed).toBe(true);
    }
  });
});
