import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import mongoose from 'mongoose';
import request from 'supertest';
import { generateKeyPairSync } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * End-to-end coverage of the admin API: the real Express stack, the real middleware chain, the real
 * service layer, against a real MongoDB (in-memory).
 *
 * Environment is configured *before* the application modules are required, because `@config` reads
 * `process.env` at import time (and `@database` composes its URL then). `require` is used rather than
 * a top-level `import` precisely so that ordering is under our control — imports would be hoisted
 * above the assignments.
 *
 * What this suite is protecting: session issuance, CSRF enforcement, capability checks, account
 * lockout, and the signing flow including the audit trail.
 */

const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'aura-integration-')));
const firmwareDir = join(workspace, 'firmwares');
const keyPath = join(workspace, 'signing.pem');

// Starting an in-memory mongod and seeding accounts takes longer than Jest's default hook budget.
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

// --- test doubles for the application's collaborator modules ------------------
let bootstrap: {
  createApplication: () => Promise<unknown>;
  getServer: (app: unknown) => Server;
  startApplication: (app: unknown, port: string | number) => Promise<void>;
  closeDatabaseConnection: (app?: unknown) => Promise<void>;
};
let resetAllLimiters: () => void;

// Passwords must satisfy the real policy, which rejects anything containing the account's own email
// local part or display name — hence no account words below.
const ADMIN = { email: 'admin@aura.test', password: 'correct-horse-battery-9' };
const VIEWER = { email: 'viewer@aura.test', password: 'battery-staple-correct-7' };
const OPERATOR = { email: 'operator@aura.test', password: 'staple-horse-correct-42' };

const cookieJar = new Map<string, string>();

const readCookies = (response: request.Response): void => {
  const raw = response.headers['set-cookie'];
  if (!raw) return;

  const list: string[] = Array.isArray(raw) ? raw : [raw];

  for (const cookie of list) {
    const [pair] = cookie.split(';');
    const index = pair.indexOf('=');
    if (index === -1) continue;

    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();

    if (value === '' || cookie.includes('Expires=Thu, 01 Jan 1970')) cookieJar.delete(name);
    else cookieJar.set(name, value);
  }
};

const cookieHeader = (): string => [...cookieJar.entries()].map(([name, value]) => `${name}=${value}`).join('; ');

const csrfToken = (): string => cookieJar.get('aura_csrf') ?? '';

/** Polls until a condition holds, so tests can wait on an event that fires on a later tick. */
const waitUntil = async (predicate: () => boolean, timeoutMs = 3_000): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise(resolve => setTimeout(resolve, 20));
  }

  return predicate();
};

/**
 * The suite talks to a real listening socket rather than handing supertest the app object. That makes
 * `Host` and `Origin` consistent, which the CSRF origin check depends on.
 */
const server = () => baseUrl;

/** Signs in and leaves the session plus CSRF cookies in the jar. */
const login = async (credentials: { email: string; password: string }) => {
  const response = await request(server()).post('/api/admin/auth/login').send(credentials);
  readCookies(response);
  return response;
};

beforeAll(async () => {
  try {
    // Firmware tree and signing key used by the signing tests.
    mkdirSync(join(firmwareDir, 'climate', '2'), { recursive: true });
    writeFileSync(join(firmwareDir, 'climate', '2', 'firmware-2.0.0.bin'), 'INTEGRATION-FIRMWARE-BYTES');
    writeFileSync(keyPath, generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), {
      mode: 0o600,
    });

    mongo = await MongoMemoryServer.create();
    process.env.DB_URI = mongo.getUri('aura-integration');
    process.env.FIRMWARE_DIR = firmwareDir;
    process.env.SIGNING_KEY_PATH = keyPath;
    // Keep the suite fast; password-format behaviour is covered by the unit tests.
    process.env.SCRYPT_COST = '4096';
    process.env.NODE_ENV = 'test';

    bootstrap = require('@/bootstrap/create-application');
    resetAllLimiters = require('@common/rate-limit').resetAllLimiters;

    app = await bootstrap.createApplication();
    await mongoose.connection.asPromise();

    httpServer = bootstrap.getServer(app).listen(0);
    await new Promise<void>(resolve => httpServer.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    // Seed the operator accounts through the service layer, which applies real password policy.
    const AuthService = require('@modules/auth/auth.service').default;
    const authService = new AuthService();
    await authService.createUser({ email: ADMIN.email, name: 'Admin', role: 'admin', password: ADMIN.password });
    await authService.createUser({ email: VIEWER.email, name: 'Viewer', role: 'viewer', password: VIEWER.password });
  } catch (error) {
    // Jest otherwise reports a failing hook as blank test bodies, which is very hard to act on.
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
  cookieJar.clear();
  resetAllLimiters?.();
});

describe('POST /api/admin/auth/login', () => {
  it('rejects an unknown account and a wrong password identically, without enumerating users', async () => {
    const unknown = await request(server()).post('/api/admin/auth/login').send({ email: 'nobody@aura.test', password: 'whatever-long-enough' });
    const wrongPassword = await request(server()).post('/api/admin/auth/login').send({ email: ADMIN.email, password: 'wrong-long-enough-pass' });

    expect(unknown.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(unknown.body.message).toBe(wrongPassword.body.message);
    expect(unknown.body.message).not.toMatch(/exist|found|unknown account/i);
  });

  it('rejects a malformed body with a validation error', async () => {
    const response = await request(server()).post('/api/admin/auth/login').send({ email: 'not-an-email', password: 'x' });

    expect(response.status).toBe(400);
  });

  it('rejects unknown extra properties, so a caller cannot smuggle fields into the handler', async () => {
    const response = await request(server()).post('/api/admin/auth/login').send({ email: ADMIN.email, password: ADMIN.password, role: 'admin' });

    expect(response.status).toBe(400);
  });

  it('issues an HttpOnly session cookie and a readable CSRF cookie on success', async () => {
    const response = await login(ADMIN);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ email: ADMIN.email, role: 'admin' });
    expect(response.body.capabilities).toContain('users:manage');

    const cookies = (response.headers['set-cookie'] as unknown as string[]) ?? [];
    const session = cookies.find(cookie => cookie.startsWith('aura_session='));
    const csrf = cookies.find(cookie => cookie.startsWith('aura_csrf='));

    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Strict/i);
    // The client must be able to read the CSRF token, so that cookie is deliberately not HttpOnly.
    expect(csrf).toBeDefined();
    expect(csrf).not.toMatch(/HttpOnly/i);
  });

  it('never returns credential material in the response body', async () => {
    const response = await login(ADMIN);
    const serialised = JSON.stringify(response.body);

    expect(serialised).not.toContain('passwordHash');
    expect(serialised).not.toContain(ADMIN.password);
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('locks an account after repeated failures', async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await request(server()).post('/api/admin/auth/login').send({ email: ADMIN.email, password: 'definitely-wrong-pass' });
      expect(response.status).toBe(401);
    }

    const locked = await request(server()).post('/api/admin/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
    expect(locked.status).toBe(429);

    // Unlock for the following tests.
    const UserModel = require('@modules/auth/user.model').default;
    await UserModel.updateOne({ email: ADMIN.email }, { $set: { failedLoginAttempts: 0, lockedUntil: null } });
  });
});

describe('session lifecycle', () => {
  it('requires authentication for the session endpoint', async () => {
    const response = await request(server()).get('/api/admin/auth/session');

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Authentication required');
  });

  it('rejects a forged session token', async () => {
    const response = await request(server()).get('/api/admin/auth/session').set('Cookie', 'aura_session=not-a-real-token');

    expect(response.status).toBe(401);
  });

  it('returns the current identity once authenticated', async () => {
    await login(ADMIN);

    const response = await request(server()).get('/api/admin/auth/session').set('Cookie', cookieHeader());

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(ADMIN.email);
    // The CSRF token is never returned: the server stores only its digest.
    expect(JSON.stringify(response.body)).not.toContain(csrfToken());
  });

  it('revokes the session on logout and clears the cookies', async () => {
    await login(ADMIN);
    const sessionCookie = cookieHeader();

    const logout = await request(server()).post('/api/admin/auth/logout').set('Cookie', sessionCookie).set('X-CSRF-Token', csrfToken());
    expect(logout.status).toBe(204);

    // Replaying the old session token must now fail.
    const replay = await request(server()).get('/api/admin/auth/session').set('Cookie', sessionCookie);
    expect(replay.status).toBe(401);
  });
});

describe('CSRF protection', () => {
  it('refuses a state-changing request with no CSRF header', async () => {
    await login(ADMIN);

    const response = await request(server()).post('/api/admin/auth/logout').set('Cookie', cookieHeader());

    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/CSRF/i);
  });

  it('refuses a state-changing request with a wrong CSRF token', async () => {
    await login(ADMIN);

    const response = await request(server())
      .post('/api/admin/auth/logout')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/CSRF/i);
  });

  it('refuses a cross-origin request even when the CSRF token is correct', async () => {
    await login(ADMIN);

    const response = await request(server())
      .post('/api/admin/auth/logout')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .set('Origin', 'https://evil.example.com');

    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/origin/i);
  });

  it('allows a same-origin request carrying the correct token', async () => {
    await login(ADMIN);

    const response = await request(server())
      .post('/api/admin/auth/logout')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .set('Origin', baseUrl);

    expect(response.status).toBe(204);
  });

  it('does not require a CSRF token for safe reads', async () => {
    await login(ADMIN);

    const response = await request(server()).get('/api/admin/devices').set('Cookie', cookieHeader());

    expect(response.status).toBe(200);
  });
});

describe('capability enforcement', () => {
  it('denies admin-only routes to a viewer', async () => {
    await login(VIEWER);

    const users = await request(server()).get('/api/admin/users').set('Cookie', cookieHeader());
    const audit = await request(server()).get('/api/admin/audit-logs').set('Cookie', cookieHeader());

    expect(users.status).toBe(403);
    expect(audit.status).toBe(403);
    expect(users.body.message).toMatch(/permission/i);
  });

  it('allows read-only operational routes for a viewer', async () => {
    await login(VIEWER);

    for (const path of ['/api/admin/devices', '/api/admin/firmwares', '/api/admin/downloads']) {
      const response = await request(server()).get(path).set('Cookie', cookieHeader());
      expect(response.status).toBe(200);
    }
  });

  it('denies signing to a viewer but allows the public key to be read', async () => {
    await login(VIEWER);

    const key = await request(server()).get('/api/admin/signing/key').set('Cookie', cookieHeader());
    expect(key.status).toBe(200);
    expect(key.body.publicKeyPem).toContain('BEGIN PUBLIC KEY');

    const firmware = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());
    const firmwareId = firmware.body.items[0].id;

    const sign = await request(server())
      .post('/api/admin/signing/sign')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ firmwareId });

    expect(sign.status).toBe(403);
  });

  it('allows an admin to list operators', async () => {
    await login(ADMIN);

    const response = await request(server()).get('/api/admin/users').set('Cookie', cookieHeader());

    expect(response.status).toBe(200);
    expect(response.body.items.map((user: { email: string }) => user.email)).toEqual(expect.arrayContaining([ADMIN.email, VIEWER.email]));
    // Hashes must never be serialised.
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('records a denied authorization attempt in the audit trail', async () => {
    await login(VIEWER);
    await request(server()).get('/api/admin/users').set('Cookie', cookieHeader());

    await login(ADMIN);
    const audit = await request(server()).get('/api/admin/audit-logs').set('Cookie', cookieHeader()).query({ action: 'authz.denied' });

    expect(audit.status).toBe(200);
    expect(audit.body.items.length).toBeGreaterThan(0);
    expect(audit.body.items[0]).toMatchObject({ action: 'authz.denied', result: 'failure' });
  });
});

describe('firmware inventory endpoints', () => {
  it('lists devices discovered from the firmware tree', async () => {
    await login(VIEWER);

    const response = await request(server()).get('/api/admin/devices').set('Cookie', cookieHeader());

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]).toMatchObject({ device: 'climate', firmwareCount: 1, latest: { filename: 'firmware-2.0.0.bin' } });
  });

  it('lists firmware with pagination metadata and no signature yet', async () => {
    await login(VIEWER);

    const response = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 1, total: 1, totalPages: 1 });
    expect(response.body.items[0]).toMatchObject({ device: 'climate', hardwareRevision: '2', signature: null });
  });

  it('serves artifact bytes and records the download', async () => {
    await login(VIEWER);

    const list = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());
    const firmwareId = list.body.items[0].id;

    const download = await request(server()).get(`/api/admin/firmwares/${firmwareId}/download`).set('Cookie', cookieHeader());

    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toMatch(/application\/octet-stream/);
    expect(download.headers['cache-control']).toBe('no-store');

    // application/octet-stream is buffered as binary by the HTTP client, so read whichever form it used.
    const body = Buffer.isBuffer(download.body) ? download.body.toString('utf8') : download.text;
    expect(body).toBe('INTEGRATION-FIRMWARE-BYTES');
  });

  it('rejects a traversal attempt through the firmware id', async () => {
    await login(ADMIN);

    const traversal = Buffer.from('../../etc/passwd', 'utf8').toString('base64url');
    const response = await request(server()).get(`/api/admin/firmwares/${traversal}/download`).set('Cookie', cookieHeader());

    expect([400, 404]).toContain(response.status);
  });
});

describe('signing endpoint', () => {
  it('signs an artifact, persists a .sig, and records the action', async () => {
    await login(ADMIN);

    const list = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());
    const firmwareId = list.body.items[0].id;

    const sign = await request(server())
      .post('/api/admin/signing/sign')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ firmwareId });

    expect(sign.status).toBe(201);
    expect(sign.body).toMatchObject({ algorithm: 'ecdsa-p256-sha256', signedBy: ADMIN.email });
    expect(sign.body.signatureBase64).toBeTruthy();
    expect(sign.body.artifactSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(sign.body).not.toHaveProperty('privateKey');
    expect(JSON.stringify(sign.body)).not.toContain('PRIVATE');

    // The detached signature is on disk next to the artifact.
    expect(existsSync(join(firmwareDir, 'climate', '2', 'firmware-2.0.0.bin.sig'))).toBe(true);

    const audit = await request(server()).get('/api/admin/audit-logs').set('Cookie', cookieHeader()).query({ action: 'firmware.sign' });
    expect(audit.body.items[0]).toMatchObject({ action: 'firmware.sign', result: 'success', actorEmail: ADMIN.email });

    // And the signature verifies against the bytes on disk.
    const verify = await request(server())
      .post('/api/admin/signing/verify')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ firmwareId });

    expect(verify.body).toMatchObject({ valid: true, matchesStoredArtifact: true });
  });

  it('reports an invalid signature as verification failure without erroring', async () => {
    await login(ADMIN);

    const list = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());
    const firmwareId = list.body.items[0].id;

    const verify = await request(server())
      .post('/api/admin/signing/verify')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ firmwareId, signatureBase64: Buffer.from('garbage-signature').toString('base64') });

    expect(verify.status).toBe(200);
    expect(verify.body.valid).toBe(false);
  });

  it('requires CSRF for signing', async () => {
    await login(ADMIN);

    const list = await request(server()).get('/api/admin/firmwares').set('Cookie', cookieHeader());
    const response = await request(server())
      .post('/api/admin/signing/sign')
      .set('Cookie', cookieHeader())
      .send({ firmwareId: list.body.items[0].id });

    expect(response.status).toBe(403);
  });
});

describe('operator management', () => {
  it('creates an operator and lets them sign in with the granted role', async () => {
    await login(ADMIN);

    const created = await request(server())
      .post('/api/admin/users')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ email: 'operator@aura.test', name: 'Operator', role: 'operator', password: OPERATOR.password });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ email: 'operator@aura.test', role: 'operator' });
    expect(created.body).not.toHaveProperty('passwordHash');

    cookieJar.clear();
    const operatorLogin = await login({ email: 'operator@aura.test', password: OPERATOR.password });

    expect(operatorLogin.status).toBe(200);
    expect(operatorLogin.body.capabilities).toContain('signing:sign');
    expect(operatorLogin.body.capabilities).not.toContain('users:manage');
  });

  it('refuses a password that fails policy', async () => {
    await login(ADMIN);

    const response = await request(server())
      .post('/api/admin/users')
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ email: 'weak@aura.test', name: 'Weak', role: 'viewer', password: 'short' });

    expect(response.status).toBe(400);
  });

  it('refuses to let an admin change their own role, avoiding a lockout', async () => {
    await login(ADMIN);

    const me = await request(server()).get('/api/admin/auth/session').set('Cookie', cookieHeader());

    const response = await request(server())
      .patch(`/api/admin/users/${me.body.user.id}`)
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ role: 'viewer' });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/your own role/i);
  });

  it('revokes sessions when an operator is disabled', async () => {
    await login(ADMIN);

    const users = await request(server()).get('/api/admin/users').set('Cookie', cookieHeader());
    const operator = users.body.items.find((user: { email: string }) => user.email === 'operator@aura.test');

    const disabled = await request(server())
      .patch(`/api/admin/users/${operator.id}`)
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken())
      .send({ status: 'disabled' });

    expect(disabled.status).toBe(200);
    expect(disabled.body.status).toBe('disabled');

    cookieJar.clear();
    const loginAttempt = await login({ email: 'operator@aura.test', password: OPERATOR.password });
    expect(loginAttempt.status).toBe(403);
  });
});

describe('response hardening', () => {
  it('sends a restrictive security policy on application responses', async () => {
    // Asserted against a real application response. Express's built-in 404 handler replaces the
    // policy — see the test below for that interaction.
    const response = await request(server()).get('/api/admin/auth/session');
    expect(response.status).toBe(401);

    const csp = String(response.headers['content-security-policy']);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("img-src 'self' data:");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");

    // A blanket script lock: inline scripts are never permitted, only same-origin bundles.
    expect(csp).not.toContain("script-src 'unsafe-inline'");
    expect(csp).not.toContain('unsafe-eval');

    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(response.headers['cross-origin-resource-policy']).toBe('same-origin');
    // The legacy header must agree with `frame-ancestors 'none'` rather than being looser than it.
    expect(response.headers['x-frame-options']).toBe('DENY');
  });

  it('applies the application policy to unmatched routes rather than a framework override', async () => {
    // Express's `finalhandler` used to answer an unmatched path with 404 and replace the CSP with its
    // own `default-src 'none'`, so a bare 404 was subject to a different (stricter) policy than the rest
    // of the app. Nest answers unmatched paths itself without touching the headers, so the application
    // policy set by helmet now applies consistently — including here. Asserted rather than assumed: a
    // future change that reintroduces a second policy source would show up as a failure.
    const response = await request(server()).get('/definitely-missing');

    expect(response.status).toBe(404);
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    // The not-found body is framework-generated, so it must not disclose internals either.
    expect(JSON.stringify(response.body)).not.toMatch(/node_modules|\.ts:\d+/);
  });

  it('does not advertise the framework', async () => {
    const response = await request(server()).get('/api/admin/auth/session');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('marks admin responses as non-cacheable and tags them with a request id', async () => {
    await login(ADMIN);

    const response = await request(server()).get('/api/admin/devices').set('Cookie', cookieHeader());

    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('does not reveal whether a route exists to an unauthenticated caller', async () => {
    // Session middleware answers before route lookup, so probing unknown paths is indistinguishable
    // from probing real ones.
    const unknown = await request(server()).get('/api/admin/definitely-not-a-route');
    const real = await request(server()).get('/api/admin/users');

    expect(unknown.status).toBe(401);
    expect(real.status).toBe(401);
    expect(unknown.body.message).toBe(real.body.message);
  });

  it('never includes a stack trace or internal path in an error body', async () => {
    const responses = await Promise.all([
      request(server()).get('/api/admin/auth/session'),
      request(server()).post('/api/admin/auth/login').send({ email: 'not-an-email', password: 'x' }),
      request(server()).get('/api/admin/devices'),
    ]);

    for (const response of responses) {
      const body = JSON.stringify(response.body);
      expect(body).not.toMatch(/node_modules|\.ts:\d+|at Object\./);
    }
  });
});

/**
 * Start-up failures are the hardest thing to diagnose from a terminal, because a file watcher reports
 * them as "app crashed" without the underlying reason. These tests pin the diagnostics that replaced
 * that.
 */
describe('start-up diagnostics', () => {
  it('names the busy port and exits, instead of failing anonymously', async () => {
    // `require` inside the test, matching the rest of this file: `@config` reads the environment when
    // it is first imported, so the application modules must not be pulled in early.
    const { createServer } = require('http');
    const { logger } = require('@utils/logger');

    // Occupy a port so binding fails — the situation a second dev server creates.
    const blocker = createServer();
    await new Promise<void>(resolve => blocker.listen(0, () => resolve()));
    const busyPort = (blocker.address() as AddressInfo).port;

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => logger);

    try {
      const conflicting = await bootstrap.createApplication();
      // Not awaited: the failure is reported through the rejection and the log, and awaiting it would
      // hide the diagnostic behind an exception before the assertions run.
      const started = bootstrap.startApplication(conflicting, busyPort).catch(() => undefined);

      await waitUntil(() => exitSpy.mock.calls.length > 0);
      await started;

      expect(exitSpy).toHaveBeenCalledWith(1);

      const message = errorSpy.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');

      expect(message).toContain(`Port ${busyPort} is already in use`);
      // Accurate is not enough — the message has to tell the operator what to do next.
      expect(message).toContain('lsof -nP -iTCP');
      expect(message).toContain('PORT');
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
      await new Promise<void>(resolve => blocker.close(() => resolve()));
    }
  });
});
