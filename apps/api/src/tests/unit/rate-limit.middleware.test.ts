import { NextFunction, Request, Response } from 'express';
import { rateLimitMiddleware } from '@common/middleware/rate-limit.middleware';
import { logger } from '@utils/logger';
import { SlidingWindowRateLimiter } from '@utils/rate-limit';

/**
 * The prefix limiter in front of `/api/admin` and `/aura`.
 *
 * A limiter that silently fails open is worse than none, so these tests pin the observable contract:
 * the budget headers on the way through, a 429 (with `Retry-After`) on the way out, `next` never being
 * called for a rejected request, and a rejection body that leaks neither a filesystem path nor the
 * rejected value.
 */
describe('rateLimitMiddleware', () => {
  const createResponse = () => {
    const headers: Record<string, string> = {};
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });

    return {
      headers,
      json,
      status,
      res: {
        setHeader: (name: string, value: string) => {
          headers[name] = value;
        },
        status,
      } as unknown as Response,
    };
  };

  const createRequest = (overrides: Partial<Request> = {}): Request =>
    ({ method: 'GET', originalUrl: '/aura/climate/2.0.0', headers: {}, ip: '203.0.113.9', ...overrides } as unknown as Request);

  it('lets a request inside the budget through and advertises the remaining budget', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 2, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api' });
    const { res, headers } = createResponse();
    const next = jest.fn();

    middleware(createRequest(), res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    expect(headers['X-RateLimit-Limit']).toBe('2');
    expect(headers['X-RateLimit-Remaining']).toBe('1');
    expect(headers['Retry-After']).toBeUndefined();
  });

  it('rejects the request over budget with 429, Retry-After and no call to next', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api' });
    const next = jest.fn();

    const first = createResponse();
    middleware(createRequest(), first.res, next as unknown as NextFunction);
    expect(next).toHaveBeenCalledTimes(1);

    const second = createResponse();
    middleware(createRequest(), second.res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1); // still only the first request
    expect(second.status).toHaveBeenCalledWith(429);
    expect(second.json).toHaveBeenCalledWith({ message: 'Too many requests. Please slow down.' });
    expect(second.headers['Retry-After']).toBeDefined();
    expect(Number(second.headers['Retry-After'])).toBeGreaterThanOrEqual(1);
    expect(second.headers['X-RateLimit-Remaining']).toBe('0');
  });

  it('uses the caller-supplied message and echoes the request id when one is present', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'ota-downloads', message: 'Firmware download limit reached' });

    middleware(createRequest(), createResponse().res, jest.fn() as unknown as NextFunction);

    const { res, json } = createResponse();
    middleware(createRequest({ headers: { 'x-request-id': 'req-42' } }), res, jest.fn() as unknown as NextFunction);

    expect(json).toHaveBeenCalledWith({ message: 'Firmware download limit reached', requestId: 'req-42' });
  });

  it('keys the budget per client address', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api' });

    middleware(createRequest({ ip: '198.51.100.1' }), createResponse().res, jest.fn() as unknown as NextFunction);
    middleware(createRequest({ ip: '198.51.100.2' }), createResponse().res, jest.fn() as unknown as NextFunction);

    const { res, status } = createResponse();
    middleware(createRequest({ ip: '198.51.100.1' }), res, jest.fn() as unknown as NextFunction);

    expect(status).toHaveBeenCalledWith(429);
  });

  it('honours a custom key function', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api', key: req => String(req.headers['x-device'] ?? '') });

    middleware(createRequest({ headers: { 'x-device': 'climate' } }), createResponse().res, jest.fn() as unknown as NextFunction);

    const allowed = createResponse();
    middleware(createRequest({ headers: { 'x-device': 'thermostat' } }), allowed.res, jest.fn() as unknown as NextFunction);
    expect(allowed.status).not.toHaveBeenCalled();

    const rejected = createResponse();
    middleware(createRequest({ headers: { 'x-device': 'climate' } }), rejected.res, jest.fn() as unknown as NextFunction);
    expect(rejected.status).toHaveBeenCalledWith(429);
  });

  it('logs a sanitized rejection instead of the raw request line', () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api' });

    middleware(createRequest(), createResponse().res, jest.fn() as unknown as NextFunction);

    const hostile = createRequest({ originalUrl: '/aura/climate/versions\ninjected-line' });
    middleware(hostile, createResponse().res, jest.fn() as unknown as NextFunction);

    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line).toContain('[rate-limit:device-api]');
    expect(line).toContain('429');
    expect(line).not.toContain('\n');
    expect(line).toContain('injected-line'); // flattened, not dropped, so the attempt stays visible

    warn.mockRestore();
  });

  it('does not leak a filesystem path or the rejected value in the response body', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: 60_000 });
    const middleware = rateLimitMiddleware({ limiter, name: 'device-api' });

    middleware(createRequest(), createResponse().res, jest.fn() as unknown as NextFunction);

    const { res, json } = createResponse();
    middleware(createRequest({ originalUrl: '/aura/..%2F..%2Fetc/versions' }), res, jest.fn() as unknown as NextFunction);

    const body = JSON.stringify(json.mock.calls[0][0]);
    expect(body).not.toContain('/etc');
    expect(body).not.toContain('..%2F');
    expect(body).toBe(JSON.stringify({ message: 'Too many requests. Please slow down.' }));
  });
});
