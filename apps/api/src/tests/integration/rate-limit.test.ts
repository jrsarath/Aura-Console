import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import type { Server } from 'http';
import { tmpdir } from 'os';
import { join } from 'path';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Proves that the rate limits are *actually applied*, not merely declared.
 *
 * The audit finding behind this suite was that an admin limiter existed and was never mounted, so the
 * assertions here are deliberately about observable behaviour on a real listening socket: a budget
 * header on every response, a decreasing remainder, and a 429 with `Retry-After` once the budget is
 * gone. The limits are set to small values through the same environment variables deployment uses, which
 * also shows the limits are configurable rather than hardcoded.
 *
 * Kept in its own file because `@config` snapshots the environment at import time: a suite that needs
 * `RATE_LIMIT_*_PER_MINUTE=2` would distort every other suite in the same module registry.
 */

const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'aura-rate-limit-')));
const firmwareDir = join(workspace, 'firmwares');

const ADMIN_LIMIT = 30;
const DEVICE_LIMIT = 2;
/**
 * The per-IP-and-account budget for login (10/15 min) — the tightest login limit, and the one this
 * suite exhausts.
 *
 * The per-IP login budget (30/15 min) is deliberately left as `ADMIN_LIMIT` so that the `/api/admin`
 * prefix limiter stays coarser than login: the prefix must never be what blocks a password guess,
 * otherwise the finer-grained login limiters would be untestable (and unnoticed in production).
 */
const LOGIN_ACCOUNT_LIMIT = 10;

const ENV_KEYS = ['DB_URI', 'NODE_ENV', 'FIRMWARE_DIR', 'SCRYPT_COST', 'RATE_LIMIT_ADMIN_PER_MINUTE', 'RATE_LIMIT_DEVICE_PER_MINUTE'] as const;
const originalEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]])) as Record<string, string | undefined>;

const restoreEnv = (): void => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

jest.setTimeout(60_000);

let mongo: MongoMemoryServer;
let bootstrap: {
  createApplication: () => Promise<unknown>;
  getServer: (app: unknown) => { listen: (port: number) => Server };
  closeDatabaseConnection: (app?: unknown) => Promise<void>;
};
let config: { RATE_LIMIT_ADMIN_PER_MINUTE: number; RATE_LIMIT_DEVICE_PER_MINUTE: number };
let resetAllLimiters: () => void;
let httpServer: Server;
let app: unknown;

const get = (path: string) => request(httpServer).get(path);

beforeAll(async () => {
  try {
    mkdirSync(join(firmwareDir, 'climate', '1.0.0'), { recursive: true });
    writeFileSync(join(firmwareDir, 'climate', '1.0.0', 'firmware-1.0.0.bin'), 'RATE-LIMIT-FIRMWARE');

    mongo = await MongoMemoryServer.create();
    process.env.DB_URI = mongo.getUri('aura-rate-limit');
    process.env.NODE_ENV = 'test';
    process.env.FIRMWARE_DIR = firmwareDir;
    process.env.SCRYPT_COST = '4096';
    process.env.RATE_LIMIT_ADMIN_PER_MINUTE = String(ADMIN_LIMIT);
    process.env.RATE_LIMIT_DEVICE_PER_MINUTE = String(DEVICE_LIMIT);

    bootstrap = require('@/bootstrap/create-application');
    config = require('@config');
    resetAllLimiters = require('@common/rate-limit').resetAllLimiters;

    app = await bootstrap.createApplication();
    await mongoose.connection.asPromise();

    httpServer = bootstrap.getServer(app).listen(0);
    await new Promise<void>(resolve => httpServer.once('listening', () => resolve()));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('SETUP FAILED:', (error as Error)?.stack ?? error);
    throw error;
  }
});

afterAll(async () => {
  await new Promise<void>(resolve => (httpServer ? httpServer.close(() => resolve()) : resolve()));
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await bootstrap?.closeDatabaseConnection(app).catch(() => undefined);
  await mongo?.stop();
  rmSync(workspace, { recursive: true, force: true });
  restoreEnv();
}, 60_000);

beforeEach(() => {
  resetAllLimiters?.();
});

describe('configuration', () => {
  it('reads the limits from the environment instead of hardcoding them', () => {
    expect(config.RATE_LIMIT_ADMIN_PER_MINUTE).toBe(ADMIN_LIMIT);
    expect(config.RATE_LIMIT_DEVICE_PER_MINUTE).toBe(DEVICE_LIMIT);
  });
});

describe('device-facing OTA rate limiting', () => {
  it('allows the configured budget, then rejects with Retry-After', async () => {
    const first = await get('/aura/climate/versions').expect(200);
    expect(first.headers['x-ratelimit-limit']).toBe(String(DEVICE_LIMIT));
    expect(first.headers['x-ratelimit-remaining']).toBe('1');

    const second = await get('/aura/climate/1.0.0/firmware-1.0.0.bin').expect(200);
    expect(Buffer.isBuffer(second.body) ? second.body.toString('utf8') : second.text).toBe('RATE-LIMIT-FIRMWARE');
    expect(second.headers['x-ratelimit-remaining']).toBe('0');

    const third = await get('/aura/climate/versions').expect(429);
    expect(third.body.message).toBe('Too many requests. Please slow down.');
    expect(Number(third.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(third.headers['x-ratelimit-remaining']).toBe('0');

    // A rejected request is not charged again, so backing off does not extend the penalty.
    const fourth = await get('/aura/climate/versions').expect(429);
    expect(fourth.headers['x-ratelimit-remaining']).toBe('0');
  });

  it('limits unmatched /aura paths too, so probing the endpoint is throttled', async () => {
    await get('/aura/climate/nope/nope/nope').expect(404);
    await get('/aura/..%2f..%2fetc/versions').expect(400);

    const rejected = await get('/aura/anything/at/all/here').expect(429);
    expect(rejected.headers['retry-after']).toBeDefined();
  });

  it('keeps the rejection response free of filesystem detail and still applies security headers', async () => {
    await get('/aura/climate/versions').expect(200);
    await get('/aura/climate/versions').expect(200);
    const rejected = await get('/aura/climate/2.0.0/firmware-2.0.0.bin').expect(429);

    const raw = JSON.stringify(rejected.body);
    expect(raw).not.toContain(firmwareDir);
    expect(raw).not.toContain(workspace);
    expect(raw).not.toMatch(/ENOENT|node_modules|at Object\./);
    expect(rejected.headers['x-content-type-options']).toBe('nosniff');
  });

  it('uses a separate budget from the admin API', async () => {
    await get('/aura/climate/versions').expect(200);
    await get('/aura/climate/versions').expect(200);
    await get('/aura/climate/versions').expect(429);

    // The anti-NAT property that matters for real fleets: exhausting device traffic must not lock the
    // operator out of the dashboard, and vice versa.
    const admin = await get('/api/admin/users').expect(401);
    expect(admin.headers['x-ratelimit-limit']).toBe(String(ADMIN_LIMIT));
  });
});

describe('admin API rate limiting', () => {
  it('covers every /api/admin route, before authentication even runs', async () => {
    // Unauthenticated on purpose: the limiter is mounted on the path prefix, so it must reject a flood
    // of 401s as well — otherwise credential stuffing against the dashboard is unthrottled.
    const first = await get('/api/admin/users').expect(401);
    expect(first.headers['x-ratelimit-limit']).toBe(String(ADMIN_LIMIT));
    expect(first.headers['x-ratelimit-remaining']).toBe(String(ADMIN_LIMIT - 1));

    for (let attempt = 1; attempt < ADMIN_LIMIT; attempt++) await get('/api/admin/firmware').expect(401);

    const rejected = await get('/api/admin/signing/keys').expect(429);
    expect(rejected.body.message).toBe('Too many requests. Please slow down.');
    expect(Number(rejected.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(rejected.headers['x-ratelimit-limit']).toBe(String(ADMIN_LIMIT));
  });

  it('counts login attempts against the /api/admin prefix budget as well', async () => {
    // Documented coupling, not an accident: login lives under the same prefix, so a flood aimed at
    // it is stopped by the cheap prefix counter before the password is ever verified. The login
    // limiters sit on top of this one and are the binding constraint for credential guessing.
    for (let attempt = 0; attempt < ADMIN_LIMIT; attempt++) await get('/api/admin/users').expect(401);

    const blocked = await request(httpServer)
      .post('/api/admin/auth/login')
      .send({ email: 'ghost-prefix@aura.test', password: 'definitely-wrong-password' })
      .expect(429);

    expect(blocked.headers['x-ratelimit-limit']).toBe(String(ADMIN_LIMIT));
  });

  it('returns to the full budget once the window state is reset', async () => {
    for (let attempt = 0; attempt < ADMIN_LIMIT; attempt++) await get('/api/admin/users').expect(401);
    await get('/api/admin/users').expect(429);

    resetAllLimiters();

    await get('/api/admin/users').expect(401);
  });
});

describe('login rate limiting', () => {
  const GHOST_EMAIL = 'ghost-limiter@aura.test';
  const loginAttempt = () => request(httpServer).post('/api/admin/auth/login').send({ email: GHOST_EMAIL, password: 'definitely-wrong-password' });

  it('charges each attempt against the per-account budget and blocks once it is exhausted', async () => {
    // An account that does not exist is used deliberately: it has no lockout state, so a 429 here can
    // only come from a rate limiter (the account-lockout path is covered by the admin API suite).
    for (let attempt = 0; attempt < LOGIN_ACCOUNT_LIMIT; attempt++) {
      const response = await loginAttempt().expect(401);

      // Both login limiters charge every attempt (per-IP 30/15min, per-account 10/15min). The account
      // limiter is charged from inside the handler, so its headers win; whatever the order, the
      // reported remainder must fall by exactly one per attempt.
      expect(String(response.headers['x-ratelimit-limit'])).toBe(String(LOGIN_ACCOUNT_LIMIT));
      expect(Number(response.headers['x-ratelimit-remaining'])).toBe(LOGIN_ACCOUNT_LIMIT - 1 - attempt);
    }

    const blocked = await loginAttempt().expect(429);

    // Proves the account limiter is what blocked, not the coarser /api/admin prefix limiter.
    expect(blocked.headers['x-ratelimit-limit']).toBe(String(LOGIN_ACCOUNT_LIMIT));
    expect(blocked.body.message).toBe('Too many requests. Please slow down.');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);

    // The rejection must not disclose whether the account exists.
    expect(JSON.stringify(blocked.body)).not.toContain('password');
    expect(blocked.body).not.toHaveProperty('user');
  });

  it('charges the per-account budget per account, not globally', async () => {
    for (let attempt = 0; attempt < LOGIN_ACCOUNT_LIMIT; attempt++) await loginAttempt().expect(401);

    await loginAttempt().expect(429);

    // A different account from the same address still gets its own budget, so one operator's typos do
    // not lock out colleagues behind a shared NAT.
    await request(httpServer)
      .post('/api/admin/auth/login')
      .send({ email: 'other-ghost@aura.test', password: 'definitely-wrong-password' })
      .expect(401);
  });
});
