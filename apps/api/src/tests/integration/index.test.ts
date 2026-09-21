import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

/**
 * Health-check route.
 *
 * Uses an in-memory MongoDB, configured before the application modules are required, so the suite runs
 * on a clean machine with no Docker. `require` is used rather than a top-level `import` because
 * `@config` reads `process.env` at import time and imports would be hoisted above the assignments
 * below.
 */

/**
 * Environment variables this suite overrides, captured before the first assignment so they can be
 * restored on teardown. Jest reuses a worker process across test files, and `process.env` is shared, so
 * a suite that lowers `SCRYPT_COST` (or points `FIRMWARE_DIR` at a temp directory) would otherwise
 * change the behaviour of whatever runs next in the same worker.
 */
const ENV_KEYS = ['DB_URI', 'NODE_ENV', 'SCRYPT_COST', 'FIRMWARE_DIR', 'WEBUI_DIST_DIR', 'SIGNING_KEY_PATH'] as const;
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
let app: any;
let httpServer: Server;
let baseUrl = '';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.DB_URI = mongo.getUri('aura-index-test');
  process.env.NODE_ENV = 'test';
  process.env.SCRYPT_COST = '4096';

  const { createApplication, getServer } = require('@/bootstrap/create-application');

  app = await createApplication();
  await mongoose.connection.asPromise();

  httpServer = getServer(app).listen(0);
  await new Promise<void>(resolve => httpServer.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  const { closeDatabaseConnection } = require('@/bootstrap/create-application');

  await new Promise<void>(resolve => (httpServer ? httpServer.close(() => resolve()) : resolve()));
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await closeDatabaseConnection(app).catch(() => undefined);
  await mongo?.stop();
  restoreEnv();
});

describe('Testing Index', () => {
  describe('[GET] /', () => {
    it('response statusCode 200', async () => {
      const response = await request(baseUrl).get('/');
      expect(response.status).toBe(200);
    });
  });
});
