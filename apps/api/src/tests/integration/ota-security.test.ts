import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { request as httpRequest } from 'http';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { tmpdir } from 'os';
import { join } from 'path';
import mongoose from 'mongoose';
import request from 'supertest';
import type { Express } from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Security regression suite for the device-facing OTA endpoints.
 *
 * This is the only unauthenticated part of the API, and it reads the filesystem using values taken
 * straight out of the URL, so the suite is written from an attacker's point of view: every route
 * parameter is pushed through traversal, encoded separators, absolute paths, NUL bytes and symlinks, and
 * each attempt must fail without serving an out-of-tree file, without appending to an out-of-tree log,
 * and without echoing a filesystem path back to the client.
 *
 * The real application, the real `OTAService` and a real MongoDB (in-memory) are used — the service is
 * the component that performs the filesystem access, so mocking it would test nothing. `@config` reads
 * `process.env` at import time, hence `require` inside `beforeAll` rather than hoisted imports.
 */

const sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'aura-ota-security-')));
const firmwareDir = join(sandbox, 'firmwares');
const outsideDir = join(sandbox, 'outside');
const logDir = join(firmwareDir, 'logs');

const ENV_KEYS = ['DB_URI', 'NODE_ENV', 'FIRMWARE_DIR', 'SCRYPT_COST', 'SIGNING_KEY_PATH'] as const;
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
  getServer: (app: unknown) => Express;
  closeDatabaseConnection: (app?: unknown) => Promise<void>;
};
let server: Server;
let port = 0;
let app: unknown;
let DownloadModel: mongoose.Model<mongoose.Document>;

/** Written outside the firmware root: no response may ever contain this string. */
const SECRET = 'SECRET-OUTSIDE-CONTENT';

const firmwarePath = (relativePath: string): string => join(firmwareDir, relativePath);

const readLogLines = (device: string): string[] => {
  const file = join(logDir, `${device}.log`);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(line => line.length > 0);
};

/** The download record is written after the response has been sent, so tests wait for it. */
const waitForDownload = async (filter: Record<string, unknown>, timeoutMs = 5_000) => {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const record = await DownloadModel.findOne(filter).lean();
    if (record) return record;
    await new Promise(resolve => setTimeout(resolve, 25));
  }

  throw new Error(`timed out waiting for a Download record matching ${JSON.stringify(filter)}`);
};

const settle = async (ms = 150): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Sends a request whose path is *not* normalised by the client.
 *
 * Supertest builds a WHATWG URL, and that parser silently collapses `..`/`%2e%2e` segments and
 * resolves `.` before the bytes ever hit the wire — so a traversal test written with supertest would
 * assert on the client's normalisation, not the server's validation. Real ESP32 firmware, older
 * HTTP clients and hand-written attack tools do not normalise, so these cases go over a raw socket.
 */
const rawGet = (rawPath: string): Promise<{ status: number; body: string }> =>
  new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });

    req.on('error', reject);
    req.end();
  });

/** Same guarantees as `expectRejected`, for responses obtained through `rawGet`. */
const expectRawRejected = (response: { status: number; body: string }, expectedStatus: number): void => {
  expect(response.status).toBe(expectedStatus);
  expect(response.body).not.toContain(SECRET);
  expect(response.body).not.toContain(firmwareDir);
  expect(response.body).not.toContain(outsideDir);
  expect(response.body).not.toContain(sandbox);
  expect(response.body).not.toMatch(/ENOENT|EACCES|at Object\.|node_modules/);
};

/** Every traversal-shaped request the suite makes must fail this way. */
const expectRejected = (response: request.Response, expectedStatus: number): void => {
  expect(response.status).toBe(expectedStatus);

  const raw = typeof response.text === 'string' ? response.text : JSON.stringify(response.body ?? '');
  expect(raw).not.toContain(SECRET);
  expect(raw).not.toContain(firmwareDir);
  expect(raw).not.toContain(outsideDir);
  expect(raw).not.toContain(sandbox);
  expect(raw).not.toMatch(/ENOENT|EACCES|at Object\.|node_modules/);

  // Errors are one of the documented generic messages; nothing echoes the rejected value back.
  if (response.body?.message) {
    expect(String(response.body.message)).toMatch(
      /^Invalid (device name|hardware revision|firmware filename|firmware path)|^No firmware available|^Requested firmware file not found|^Firmware path is not a file$/,
    );
  }
};

beforeAll(async () => {
  try {
    // Firmware tree: the preferred layout, the legacy flat layout, and a device that only has the
    // legacy layout (which is what already-deployed devices request).
    mkdirSync(firmwarePath(join('climate', '2.0.0')), { recursive: true });
    mkdirSync(firmwarePath(join('climate', '1.0.0')), { recursive: true });
    mkdirSync(firmwarePath('valve'), { recursive: true });
    writeFileSync(firmwarePath(join('climate', '2.0.0', 'firmware-2.0.0.bin')), 'CLIMATE-2.0.0');
    writeFileSync(firmwarePath(join('climate', '1.0.0', 'firmware-1.0.0.bin')), 'CLIMATE-1.0.0');
    writeFileSync(firmwarePath(join('climate', 'legacy.bin')), 'CLIMATE-LEGACY');
    writeFileSync(firmwarePath(join('valve', 'firmware.bin')), 'VALVE-FIRMWARE');

    // Escapes: a file and a directory outside the root, both reachable through a symlink inside it.
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(join(outsideDir, 'secret.bin'), SECRET);
    symlinkSync(outsideDir, firmwarePath('evil'));
    symlinkSync(join(outsideDir, 'secret.bin'), firmwarePath(join('climate', '1.0.0', 'leaked.bin')));

    mongo = await MongoMemoryServer.create();
    process.env.DB_URI = mongo.getUri('aura-ota-security');
    process.env.NODE_ENV = 'test';
    process.env.FIRMWARE_DIR = firmwareDir;
    process.env.SCRYPT_COST = '4096';

    bootstrap = require('@/bootstrap/create-application');
    DownloadModel = require('@modules/ota/download.model').default;

    app = await bootstrap.createApplication();
    await mongoose.connection.asPromise();
    // Bind a real listening socket: the raw traversal probes below need to put a non-normalised path on
    // the wire, which a WHATWG-URL client will not do.
    server = bootstrap.getServer(app).listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    port = (server.address() as AddressInfo).port;
    await DownloadModel.deleteMany({});
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('SETUP FAILED:', (error as Error)?.stack ?? error);
    throw error;
  }
});

afterAll(async () => {
  await new Promise<void>(resolve => server?.close(() => resolve()));
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await bootstrap?.closeDatabaseConnection(app).catch(() => undefined);
  await mongo?.stop();
  rmSync(sandbox, { recursive: true, force: true });
  restoreEnv();
}, 60_000);

describe('GET /aura/:device/versions', () => {
  it('lists the artifacts of a device, newest hardware revision first', async () => {
    const response = await request(server).get('/aura/climate/versions').expect(200);

    expect(response.body.device).toBe('climate');
    expect(response.body.hardwareRevision).toBeNull();
    expect(response.body.versions.map((version: { filename: string }) => version.filename)).toEqual([
      'firmware-2.0.0.bin',
      'firmware-1.0.0.bin',
      'legacy.bin',
    ]);
    // The out-of-tree symlink is invisible, and no response field leaks a filesystem path.
    expect(JSON.stringify(response.body)).not.toContain('leaked.bin');
    expect(JSON.stringify(response.body)).not.toContain(firmwareDir);
  });

  it('reports an unknown device as an empty list rather than an error', async () => {
    const response = await request(server).get('/aura/does-not-exist/versions').expect(200);

    expect(response.body).toEqual({ device: 'does-not-exist', hardwareRevision: null, versions: [] });
  });

  it('is rate limited by the device policy', async () => {
    const response = await request(server).get('/aura/climate/versions').expect(200);

    expect(response.headers['x-ratelimit-limit']).toBe('600');
    expect(Number(response.headers['x-ratelimit-remaining'])).toBeLessThanOrEqual(600);
  });
});

describe('GET /aura/:device/:hardware', () => {
  it('streams the newest artifact of the requested hardware revision', async () => {
    const response = await request(server).get('/aura/climate/2.0.0').expect(200);

    expect(response.headers['content-type']).toMatch(/application\/octet-stream/);
    expect(response.headers['content-disposition']).toContain('firmware-2.0.0.bin');
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.headers['x-device']).toBe('climate');
    expect(response.headers['x-device-hw-revision']).toBe('2.0.0');
    expect(response.headers['x-firmware-name']).toBe('firmware-2.0.0.bin');
    expect(Buffer.isBuffer(response.body) ? response.body.toString('utf8') : response.text).toBe('CLIMATE-2.0.0');
  });

  it('still serves the legacy flat layout, which deployed devices rely on', async () => {
    const response = await request(server).get('/aura/valve/whatever-hw').expect(200);

    expect(response.headers['x-device-hw-revision']).toBe('unknown');
    expect(response.headers['x-firmware-name']).toBe('firmware.bin');
    expect(Buffer.isBuffer(response.body) ? response.body.toString('utf8') : response.text).toBe('VALVE-FIRMWARE');
  });

  it('answers 404 with a generic message when no firmware is available', async () => {
    const response = await request(server).get('/aura/ghost/1.0.0').expect(404);

    expect(response.body.message).toBe('No firmware available for device/hardware revision');
    expectRejected(response, 404);
  });
});

describe('GET /aura/:device/:hardware/:file', () => {
  it('streams the exact artifact requested', async () => {
    const response = await request(server).get('/aura/climate/1.0.0/firmware-1.0.0.bin').expect(200);

    expect(response.headers['x-firmware-name']).toBe('firmware-1.0.0.bin');
    expect(Buffer.isBuffer(response.body) ? response.body.toString('utf8') : response.text).toBe('CLIMATE-1.0.0');
  });

  it('does not serve a file that another revision owns, nor an out-of-tree symlink', async () => {
    await expectRejected(await request(server).get('/aura/climate/2.0.0/firmware-1.0.0.bin'), 404);
    await expectRejected(await request(server).get('/aura/climate/1.0.0/leaked.bin'), 404);
  });
});

describe('path traversal and parameter tampering', () => {
  const traversalDevices = [
    '/aura/..%2f..%2fetc/versions',
    '/aura/..%5c..%5cetc/versions',
    '/aura/..%252f..%252fetc/versions',
    '/aura/%2e%2e%2f%2e%2e%2fetc/versions',
    '/aura/%2fetc/versions',
    '/aura/%2fetc%2fpasswd/versions',
    '/aura/..%2foutside/versions',
    '/aura/climate%00/versions',
    '/aura/climate%20/versions',
  ];

  it.each(traversalDevices)('rejects %s without leaking a path', async (url: string) => {
    expectRejected(await request(server).get(url), 400);
  });

  const traversalHardware = [
    '/aura/climate/..%2f..%2fversions',
    '/aura/climate/%2fetc/versions',
    '/aura/climate/..%5cetc/versions',
    '/aura/climate/.%2e%2f%2e%2e',
    '/aura/climate/..%00',
  ];

  it.each(traversalHardware)('rejects %s without leaking a path', async (url: string) => {
    expectRejected(await request(server).get(url), 400);
  });

  const traversalFiles = [
    '/aura/climate/2.0.0/..%2f..%2f..%2foutside%2fsecret.bin',
    '/aura/climate/2.0.0/..%5c..%5coutside%5csecret.bin',
    '/aura/climate/2.0.0/%2fetc%2fpasswd',
    '/aura/climate/2.0.0/.%2e%2fsecret.bin',
    '/aura/climate/2.0.0/..%2flegacy.bin',
    '/aura/climate/2.0.0/legacy%00.bin',
  ];

  it.each(traversalFiles)('rejects %s without leaking a path', async (url: string) => {
    expectRejected(await request(server).get(url), 400);
  });

  // Supertest (and any WHATWG-URL client) collapses `..`, `%2e%2e` and `.%2e` before sending, so these
  // go out raw: the server must reject them on its own, not rely on the client having normalised the
  // path. The expected status is what the router/validation layer actually produces — either 400 from
  // parameter validation or 404 when a `..` segment makes the path too long to match any /aura route.
  // Both are refusals; neither may serve or leak anything.
  const rawTraversal = [
    ['unencoded traversal in the device name', '/aura/../versions', 400],
    ['unencoded traversal in the hardware revision', '/aura/climate/../versions', 400],
    ['encoded dot segment in the device name', '/aura/.%2e/versions', 400],
    ['percent-encoded dot segments', '/aura/climate/%2e%2e/%2e%2e', 400],
    ['encoded separator inside the device name', '/aura/climate%2F..%2F..%2Fetc/versions', 400],
    ['unencoded traversal resolving onto a real revision', '/aura/climate/2.0.0/../1.0.0/firmware-1.0.0.bin', 404],
    ['unencoded traversal in the filename', '/aura/climate/2.0.0/../legacy.bin', 404],
    ['unencoded traversal escaping to the filesystem root', '/aura/climate/2.0.0/../../../etc/passwd', 404],
    ['unencoded traversal through every parameter', '/aura/../../etc/passwd', 404],
    ['empty segment followed by an absolute path', '/aura//etc/passwd/versions', 404],
  ] as const;

  it.each(rawTraversal)('rejects %s when the request is sent unnormalised', async (_name, rawPath, expectedStatus) => {
    expectRawRejected(await rawGet(rawPath), expectedStatus);
  });

  it('never writes a download log for a rejected request', async () => {
    const before = readdirSync(logDir).sort();

    await request(server).get('/aura/..%2f..%2fescape/versions');
    await request(server).get('/aura/climate/..%2f..%2fescape/versions');
    await request(server).get('/aura/climate/2.0.0/..%2f..%2fescape.bin');
    await settle();

    expect(readdirSync(logDir).sort()).toEqual(before);
    expect(existsSync(join(sandbox, 'escape.log'))).toBe(false);
    expect(existsSync(join(sandbox, 'outside', 'escape.log'))).toBe(false);
  });

  it('refuses an unsafe device parameter at the log-writing layer too', async () => {
    // Defence in depth: even if a future caller forgets the controller validation, the service must not
    // turn a device parameter into an arbitrary-file append.
    const OTAService = require('@modules/ota/ota.service').default;
    const service = new OTAService();
    const before = readdirSync(logDir).sort();

    await service.logDownload('../../escape', null, 'x.bin', '203.0.113.5');
    await service.logDownload('/tmp/absolute', null, 'x.bin', '203.0.113.5');

    expect(readdirSync(logDir).sort()).toEqual(before);
    expect(existsSync(join(sandbox, 'escape.log'))).toBe(false);
    expect(existsSync('/tmp/absolute.log')).toBe(false);
  });

  it('creates nothing outside the firmware root or its log directory', async () => {
    await request(server).get('/aura/..%2f..%2foutside%2fsecret.bin/versions');
    await settle();

    expect(readdirSync(outsideDir)).toEqual(['secret.bin']);
    expect(readdirSync(sandbox).sort()).toEqual(['firmwares', 'outside']);
  });
});

describe('download diagnostics', () => {
  it('records the download with allowlisted headers only and appends one text-log line', async () => {
    const logLinesBefore = readLogLines('climate').length;
    const secretCookie = 'aura_session=SECRET-SESSION-VALUE';
    // Unique per run, so the assertion cannot accidentally match a record written by an earlier test
    // that requested the same filename.
    const correlationId = `ota-diag-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const response = await request(server)
      .get('/aura/climate/2.0.0/firmware-2.0.0.bin')
      .set('Range', 'bytes=0-3')
      .set('Accept', '*/*')
      .set('User-Agent', 'ESP32 HTTPClient')
      .set('X-Request-Id', correlationId)
      .set('Cookie', secretCookie)
      .set('Authorization', 'Bearer SECRET-BEARER-TOKEN')
      .expect(200);

    expect(response.headers['content-disposition']).toContain('firmware-2.0.0.bin');

    const record = await waitForDownload({ 'headers.x-request-id': correlationId });
    const stored = record as unknown as {
      device: string;
      hardwareRevision: string | null;
      filename: string;
      status: string;
      size?: number;
      clientIp?: string;
      userAgent?: string;
      version?: string | null;
      headers: Record<string, string>;
    };

    expect(stored.device).toBe('climate');
    expect(stored.hardwareRevision).toBe('2.0.0');
    expect(stored.filename).toBe('firmware-2.0.0.bin');
    expect(stored.status).toBe('success');
    expect(stored.size).toBe('CLIMATE-2.0.0'.length);
    expect(stored.clientIp).toBeTruthy();
    expect(stored.userAgent).toBe('ESP32 HTTPClient');
    expect(stored.version).toBeNull();

    // Allowlisted diagnostics are kept...
    expect(stored.headers.range).toBe('bytes=0-3');
    expect(stored.headers.accept).toBe('*/*');
    expect(stored.headers['x-request-id']).toBe(correlationId);
    // ...and credentials never are, even though they were sent to this endpoint.
    expect(stored.headers).not.toHaveProperty('cookie');
    expect(stored.headers).not.toHaveProperty('authorization');
    expect(JSON.stringify(stored)).not.toContain('SECRET-SESSION-VALUE');
    expect(JSON.stringify(stored)).not.toContain('SECRET-BEARER-TOKEN');

    const lines = readLogLines('climate');
    expect(lines).toHaveLength(logLinesBefore + 1);
    expect(lines[lines.length - 1]).toContain('device=climate');
    expect(lines[lines.length - 1]).toContain('hw=2.0.0');
    expect(lines[lines.length - 1]).toContain('filename=firmware-2.0.0.bin');
    expect(lines[lines.length - 1]).toContain('status=success');
    expect(lines.join('\n')).not.toContain('SECRET-SESSION-VALUE');
    expect(lines.join('\n')).not.toContain('SECRET-BEARER-TOKEN');
  });

  it('writes the text log next to the artifacts, inside the firmware root', async () => {
    await request(server).get('/aura/valve/whatever-hw').expect(200);

    const record = await waitForDownload({ device: 'valve' });
    expect(record).toBeTruthy();
    expect(existsSync(join(logDir, 'valve.log'))).toBe(true);
    expect(logDir.startsWith(firmwareDir)).toBe(true);
  });

  it('does not create a record for a request that served nothing', async () => {
    const before = await DownloadModel.countDocuments({ device: 'ghost' });

    await request(server).get('/aura/ghost/1.0.0').expect(404);
    await settle();

    expect(await DownloadModel.countDocuments({ device: 'ghost' })).toBe(before);
  });
});
