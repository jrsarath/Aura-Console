import { lockoutDurationMs, SlidingWindowRateLimiter } from '@utils/rate-limit';

describe('SlidingWindowRateLimiter', () => {
  it('allows requests up to the limit and rejects the next one', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 3, windowMs: 1000 });
    const now = 1_000_000;

    expect(limiter.check('key', now).allowed).toBe(true);
    expect(limiter.check('key', now).allowed).toBe(true);

    const third = limiter.check('key', now);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);

    const fourth = limiter.check('key', now);
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
    expect(fourth.retryAfterMs).toBeGreaterThan(0);
  });

  it('tracks each key independently', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });

    expect(limiter.check('a', 1000).allowed).toBe(true);
    expect(limiter.check('a', 1000).allowed).toBe(false);
    expect(limiter.check('b', 1000).allowed).toBe(true);
  });

  it('frees budget as the window slides', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 2, windowMs: 1000 });

    expect(limiter.check('key', 0).allowed).toBe(true);
    expect(limiter.check('key', 100).allowed).toBe(true);
    expect(limiter.check('key', 200).allowed).toBe(false);

    // The first hit (t=0) falls outside the window at t=1001.
    expect(limiter.check('key', 1001).allowed).toBe(true);
  });

  it('does not count rejected attempts, so backing off is not punished', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });

    expect(limiter.check('key', 0).allowed).toBe(true);

    // Ten rejected attempts inside the window must not extend the lockout beyond t=1000.
    for (let t = 1; t <= 10; t++) expect(limiter.check('key', t).allowed).toBe(false);

    expect(limiter.check('key', 1000).allowed).toBe(true);
  });

  it('reports retryAfter as the time until the oldest hit leaves the window', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });
    limiter.check('key', 100);

    expect(limiter.check('key', 400).retryAfterMs).toBe(700);
  });

  describe('peek', () => {
    it('does not consume budget', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 2, windowMs: 1000 });

      expect(limiter.peek('key', 0).remaining).toBe(2);
      expect(limiter.peek('key', 0).remaining).toBe(2);

      limiter.check('key', 0);
      expect(limiter.peek('key', 0).remaining).toBe(1);
    });

    it('reports blocked state without recording an event', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });
      limiter.check('key', 0);

      expect(limiter.peek('key', 0).allowed).toBe(false);
      expect(limiter.check('key', 1000).allowed).toBe(true);
    });
  });

  describe('reset', () => {
    it('clears a single key', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });
      limiter.check('a', 0);
      limiter.check('b', 0);

      limiter.reset('a');

      expect(limiter.check('a', 0).allowed).toBe(true);
      expect(limiter.check('b', 0).allowed).toBe(false);
    });

    it('clears every key when called with no argument', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000 });
      limiter.check('a', 0);
      limiter.check('b', 0);

      limiter.reset();

      expect(limiter.size).toBe(0);
      expect(limiter.check('a', 0).allowed).toBe(true);
    });
  });

  describe('memory bounds', () => {
    it('evicts stale keys once maxKeys is exceeded, so rotating source IPs cannot exhaust memory', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 5, windowMs: 1000, maxKeys: 10 });

      // 100 distinct keys, all with hits that expire immediately.
      for (let i = 0; i < 100; i++) limiter.check(`key-${i}`, 10_000 + i);

      expect(limiter.size).toBeLessThanOrEqual(10);
    });

    it('keeps working after eviction', () => {
      const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });

      limiter.check('a', 0);
      limiter.check('b', 0);
      limiter.check('c', 0);

      expect(limiter.check('c', 0).allowed).toBe(false);
    });
  });

  it('rejects invalid construction parameters', () => {
    expect(() => new SlidingWindowRateLimiter({ limit: 0, windowMs: 1000 })).toThrow(/limit/);
    expect(() => new SlidingWindowRateLimiter({ limit: 1, windowMs: 0 })).toThrow(/windowMs/);
  });
});

describe('lockoutDurationMs', () => {
  it('is zero for no failures', () => {
    expect(lockoutDurationMs(0)).toBe(0);
  });

  it('doubles with each additional failure', () => {
    expect(lockoutDurationMs(1)).toBe(60_000);
    expect(lockoutDurationMs(2)).toBe(120_000);
    expect(lockoutDurationMs(3)).toBe(240_000);
  });

  it('saturates at the maximum instead of growing unbounded', () => {
    expect(lockoutDurationMs(50)).toBe(15 * 60_000);
    expect(lockoutDurationMs(1000)).toBe(15 * 60_000);
  });

  it('honours explicit bounds', () => {
    expect(lockoutDurationMs(1, 1000, 5000)).toBe(1000);
    expect(lockoutDurationMs(10, 1000, 5000)).toBe(5000);
  });
});
