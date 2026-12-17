import 'reflect-metadata';
import { isUuid } from '@aura/contracts';
import { Controller, Get } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestAppHandle } from '../helpers/create-test-app';

@Controller('aura/test-boom')
class BoomTestController {
  @Get()
  explode(): never {
    throw new Error('sensitive internal stack detail');
  }
}

describe('HTTP surface separation & M0 platform invariants (Spec §1.3, §1.4, §3.5, §3.6)', () => {
  let handle: TestAppHandle;

  beforeAll(async () => {
    handle = await createTestApp({
      env: {
        RATE_LIMIT_ADMIN_PER_MINUTE: '5',
      },
      extraControllers: [BoomTestController],
    });
  });

  afterAll(async () => {
    await handle.app.close();
  });

  it('serves Surface 1 (GET /) as 200 OK with empty body, security headers, and generated X-Request-Id', async () => {
    const res = await request(handle.app.getHttpServer()).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toBe('');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(isUuid(res.headers['x-request-id'])).toBe(true);
  });

  it('echoes valid inbound X-Request-Id and replaces invalid ones', async () => {
    const valid = await request(handle.app.getHttpServer())
      .get('/')
      .set('X-Request-Id', 'trace-abc-123456');
    expect(valid.headers['x-request-id']).toBe('trace-abc-123456');

    const invalid = await request(handle.app.getHttpServer())
      .get('/')
      .set('X-Request-Id', 'bad id with spaces!!!');
    expect(invalid.headers['x-request-id']).not.toBe('bad id with spaces!!!');
    expect(isUuid(invalid.headers['x-request-id'])).toBe(true);
  });

  it('isolates Surface 3 (/api/admin/**) with uniform 401 envelope, no-store, and prefix rate limit', async () => {
    handle.rateLimiter.reset();
    for (let i = 0; i < 5; i += 1) {
      const res = await request(handle.app.getHttpServer()).get('/api/admin/non-existent-probe');
      expect(res.status).toBe(401);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.code).toBe('UNAUTHORIZED');
      expect(res.body.requestId).toBe(res.headers['x-request-id']);
    }

    const limited = await request(handle.app.getHttpServer()).get('/api/admin/non-existent-probe');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('isolates Surface 4 (/api/agent/**) with uniform 401 envelope and Cache-Control: no-store', async () => {
    const res = await request(handle.app.getHttpServer()).post('/api/agent/provisioning-jobs/claim');
    expect(res.status).toBe(401);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.code).toBe('UNAUTHORIZED');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('enforces forbidNonWhitelisted with VALIDATION_FAILED + fieldErrors on Surface 5 (/aura/**)', async () => {
    const rejected = await request(handle.app.getHttpServer()).post('/aura/ota-result').send({
      publicDeviceId: 'AURS-000001',
      result: 'success',
      privateKey: 'must-never-be-accepted',
    });
    expect(rejected.status).toBe(400);
    expect(rejected.body.code).toBe('VALIDATION_FAILED');
    expect(Array.isArray(rejected.body.fieldErrors)).toBe(true);
    expect(rejected.body.fieldErrors.some((e: { path: string }) => e.path === 'privateKey')).toBe(true);

    const validShape = await request(handle.app.getHttpServer()).post('/aura/ota-result').send({
      publicDeviceId: 'AURS-000001',
      result: 'success',
      runningVersion: '1.0.0',
    });
    expect(validShape.status).toBe(501);
    expect(validShape.body.code).toBe('NOT_IMPLEMENTED');
  });

  it('hides internal error messages and stack traces in production mode', async () => {
    const prodHandle = await createTestApp({
      env: {
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://aura:aura@localhost:5432/aura_console',
        COOKIE_SECURE: 'true',
      },
      extraControllers: [BoomTestController],
    });
    try {
      const res = await request(prodHandle.app.getHttpServer()).get('/aura/test-boom');
      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL');
      expect(res.body.message).toBe('Internal server error');
      expect(JSON.stringify(res.body)).not.toContain('sensitive internal stack detail');
      expect(res.body.requestId).toBe(res.headers['x-request-id']);
    } finally {
      await prodHandle.app.close();
    }
  });
});
