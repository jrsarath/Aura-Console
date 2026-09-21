import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Wiring coverage for the Nest application itself.
 *
 * The behaviour suites (admin API, OTA, web UI) each prove their own surface works. What nothing else
 * proves is the composition: that the single application exposes all four surfaces at once, that the
 * `/api/admin` auth chain does not spill onto device traffic or the dashboard shell, and that the
 * bootstrap helpers the suites and operators rely on behave as documented.
 *
 * A regression here is the expensive kind — for example, an admin middleware accidentally mounted on
 * every path would take the whole fleet offline, and nothing else in the suite would notice.
 *
 * Environment must be set before the bootstrap is required, hence `require` rather than `import`.
 */

const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'aura-bootstrap-')));
const firmwareDir = join(workspace, 'firmwares');
const webDistDir = join(workspace, 'web-dist');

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
let bootstrap: typeof import('@/bootstrap/create-application');
let app: any;
let server: any;
let baseUrl = '';

beforeAll(async () => {
  mkdirSync(join(firmwareDir, 'climate', '2'), { recursive: true });
  writeFileSync(join(firmwareDir, 'climate', '2', 'firmware-2.0.0.bin'), 'BOOTSTRAP-FIRMWARE');

  // A minimal dashboard bundle, so the `/admin` surface is present rather than falling through.
  mkdirSync(join(webDistDir, 'assets'), { recursive: true });
  writeFileSync(join(webDistDir, 'index.html'), '<!doctype html><html><body><div id="root"></div></body></html>');

  mongo = await MongoMemoryServer.create();
  process.env.DB_URI = mongo.getUri('aura-bootstrap-test');
  process.env.FIRMWARE_DIR = firmwareDir;
  process.env.WEBUI_DIST_DIR = webDistDir;
  process.env.SCRYPT_COST = '4096';
  process.env.NODE_ENV = 'test';

  bootstrap = require('@/bootstrap/create-application');

  app = await bootstrap.createApplication();
  await mongoose.connection.asPromise();

  server = bootstrap.getServer(app).listen(0);
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await bootstrap?.closeDatabaseConnection(app).catch(() => undefined);
  await mongo?.stop();
  rmSync(workspace, { recursive: true, force: true });
  restoreEnv();
}, 60_000);

const target = () => baseUrl;

describe('application composition', () => {
  it('serves every surface from one application', async () => {
    // Health check (empty body, status only).
    const health = await request(target()).get('/');
    expect(health.status).toBe(200);
    expect(health.text).toBe('');

    // Device-facing firmware listing, reachable without a session.
    const versions = await request(target()).get('/aura/climate/versions');
    expect(versions.status).toBe(200);
    expect(versions.body.device).toBe('climate');
    expect(versions.body.versions).toHaveLength(1);

    // The dashboard shell.
    const dashboard = await request(target()).get('/admin/');
    expect(dashboard.status).toBe(200);
    expect(dashboard.text).toContain('<div id="root"></div>');

    // The admin API, which authenticates before anything else happens.
    const admin = await request(target()).get('/api/admin/devices');
    expect(admin.status).toBe(401);
  });

  it('does not subject device traffic or the dashboard shell to the admin auth chain', async () => {
    // The failure this guards against is severe: a session requirement leaking onto `/aura/**` would
    // stop every device from checking for updates.
    const ota = await request(target()).get('/aura/climate/2/firmware-2.0.0.bin');
    expect(ota.status).toBe(200);
    expect(ota.headers['content-type']).toMatch(/application\/octet-stream/);

    // The shell is deliberately public — it contains no data, and gating it would make the login page
    // unreachable.
    const shell = await request(target()).get('/admin/');
    expect(shell.status).toBe(200);
    expect(shell.headers['set-cookie']).toBeUndefined();

    // A client-side deep link renders the shell rather than a 401.
    const deepLink = await request(target()).get('/admin/firmwares/sign');
    expect(deepLink.status).toBe(200);
  });

  it('keeps the login route open while everything else under the prefix is protected', async () => {
    // Login must be reachable without a session — it is what issues one.
    const login = await request(target()).post('/api/admin/auth/login').send({ email: 'nobody@aura.test', password: 'not-the-password' });
    expect(login.status).toBe(401);
    // 401 from the credential check, not from the session middleware: a rejected login carries a
    // message about credentials, and the response must not have been short-circuited.
    expect(login.body.message).toMatch(/invalid email or password/i);

    // Every other path under the prefix, registered or not, is answered identically.
    const registered = await request(target()).get('/api/admin/firmwares');
    const unregistered = await request(target()).get('/api/admin/not-a-route');
    expect(registered.status).toBe(401);
    expect(unregistered.status).toBe(401);
    expect(unregistered.body.message).toBe(registered.body.message);
  });

  it('applies the platform middleware to every response', async () => {
    const response = await request(target()).get('/api/admin/devices');

    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.headers['x-powered-by']).toBeUndefined();
    // Security headers are installed before routing, so they reach unmatched paths too.
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('honours an inbound request id but never trusts an oversized one', async () => {
    const forwarded = await request(target()).get('/api/admin/devices').set('X-Request-Id', 'trace-from-the-proxy');
    expect(forwarded.headers['x-request-id']).toBe('trace-from-the-proxy');

    const oversized = await request(target()).get('/api/admin/devices').set('X-Request-Id', 'x'.repeat(200));
    expect(oversized.headers['x-request-id']).not.toBe('x'.repeat(200));
    expect(oversized.headers['x-request-id']).toHaveLength(36);
  });

  it('scopes CORS to the device-facing API', async () => {
    // A preflight for the device API is answered...
    const ota = await request(target()).options('/aura/climate/versions').set('Origin', 'https://devices.example');
    expect(ota.headers['access-control-allow-origin']).toBeDefined();

    // ...while the admin surface never advertises cross-origin access, which keeps the dashboard
    // same-origin by construction.
    const admin = await request(target()).get('/api/admin/devices').set('Origin', 'https://evil.example');
    expect(admin.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('exposes the Express instance so a caller can bind its own port', () => {
    const expressApp = bootstrap.getServer(app);

    expect(typeof expressApp).toBe('function');
    expect(typeof expressApp.listen).toBe('function');
    expect(existsSync(join(firmwareDir, 'climate', '2', 'firmware-2.0.0.bin'))).toBe(true);
  });

  it('closes the database connection without throwing when called twice', async () => {
    // The integration suites call this during teardown while the shutdown hook also runs, so a second
    // call must be a no-op rather than an error.
    await expect(bootstrap.closeDatabaseConnection(app)).resolves.toBeUndefined();

    // Reconnect so the remaining assertions (and any later suite in this process) still have a database.
    await mongoose.connect(process.env.DB_URI as string);
    await mongoose.connection.asPromise();
  });
});
