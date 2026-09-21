import type { Server } from 'http';
import type { AddressInfo } from 'net';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * End-to-end coverage of the product definition layer: Product, HardwareRevision and
 * ManufacturingProfile. Real Express stack, real capability guard, real Mongo (in-memory).
 *
 * Same environment discipline as `admin-api.test.ts`: `@config` reads `process.env` at import time, so
 * the environment is set before the application modules are `require`d (imports would be hoisted above
 * the assignments).
 *
 * What this suite is protecting: the catalogue lifecycle (create → edit → activate/deactivate), the
 * product/revision relationship rule, uniqueness, validation, pagination and filters, RBAC, and the
 * audit trail for every mutation.
 */

const ENV_KEYS = ['DB_URI', 'NODE_ENV', 'SCRYPT_COST'] as const;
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
let resetAllLimiters: () => void;

let bootstrap: {
  createApplication: () => Promise<unknown>;
  getServer: (app: unknown) => Server;
  closeDatabaseConnection: (app?: unknown) => Promise<void>;
};

const ADMIN = { email: 'catalogue-admin@aura.test', password: 'correct-horse-battery-9' };
const VIEWER = { email: 'catalogue-viewer@aura.test', password: 'battery-staple-correct-7' };
const OPERATOR = { email: 'catalogue-operator@aura.test', password: 'staple-horse-correct-42' };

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

const server = () => baseUrl;

const login = async (credentials: { email: string; password: string }): Promise<request.Response> => {
  const response = await request(server()).post('/api/admin/auth/login').send(credentials);
  readCookies(response);
  return response;
};

/** Authenticated write helper: session cookie plus the CSRF token the middleware requires. */
/**
 * Asserts an audit entry exists for each action, against the given target. The audit list filters by
 * `action` (and by actor/result/date), not by target, so the target check is done on the returned rows.
 */
const expectAuditActions = async (targetId: string, actions: string[]): Promise<void> => {
  for (const action of actions) {
    const response = await get('/api/admin/audit-logs').query({ action, pageSize: 50 });

    expect(response.status).toBe(200);
    expect(response.body.items.some((entry: { action: string; targetId: string }) => entry.action === action && entry.targetId === targetId)).toBe(
      true,
    );
  }
};

const post = (path: string, body: unknown) =>
  request(server())
    .post(path)
    .set('Cookie', cookieHeader())
    .set('X-CSRF-Token', csrfToken())
    .send(body as object);

const patch = (path: string, body: unknown) =>
  request(server())
    .patch(path)
    .set('Cookie', cookieHeader())
    .set('X-CSRF-Token', csrfToken())
    .send(body as object);

const get = (path: string) => request(server()).get(path).set('Cookie', cookieHeader());

/** Creates a product through the API and returns the record. */
const createProduct = async (overrides: Record<string, unknown> = {}) => {
  const response = await post('/api/admin/products', { code: uniqueCode('A'), name: 'Aura Sensor', ...overrides });

  expect(response.status).toBe(201);
  return response.body as { id: string; code: string; name: string; slug: string; status: string };
};

let codeCounter = 0;
/** Product codes are unique across the whole collection, so every test needs its own. */
const uniqueCode = (prefix: string): string => `${prefix}${(codeCounter += 1)}`;

beforeAll(async () => {
  try {
    mongo = await MongoMemoryServer.create();
    process.env.DB_URI = mongo.getUri('aura-catalogue');
    process.env.SCRYPT_COST = '4096';
    process.env.NODE_ENV = 'test';

    bootstrap = require('@/bootstrap/create-application');
    resetAllLimiters = require('@common/rate-limit').resetAllLimiters;

    app = await bootstrap.createApplication();
    await mongoose.connection.asPromise();

    httpServer = bootstrap.getServer(app).listen(0);
    await new Promise<void>(resolve => httpServer.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    const AuthService = require('@modules/auth/auth.service').default;
    const authService = new AuthService();
    await authService.createUser({ email: ADMIN.email, name: 'Catalogue Admin', role: 'admin', password: ADMIN.password });
    await authService.createUser({ email: OPERATOR.email, name: 'Catalogue Operator', role: 'operator', password: OPERATOR.password });
    await authService.createUser({ email: VIEWER.email, name: 'Catalogue Viewer', role: 'viewer', password: VIEWER.password });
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
  restoreEnv();
}, 60_000);

beforeEach(async () => {
  cookieJar.clear();
  resetAllLimiters?.();

  // Catalogue data is global (codes must stay unique), so each test starts from a clean collection
  // rather than from the leftovers of the previous one.
  await Promise.all([
    mongoose.connection.collection('products').deleteMany({}),
    mongoose.connection.collection('hardwarerevisions').deleteMany({}),
    mongoose.connection.collection('manufacturingprofiles').deleteMany({}),
  ]);

  await login(ADMIN);
});

describe('products', () => {
  it('creates a product and returns the canonical record', async () => {
    const response = await post('/api/admin/products', { code: 'aurs', name: '  Aura Sensor  ', description: 'Matter sensor' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      code: 'AURS',
      name: 'Aura Sensor',
      slug: 'aura-sensor',
      status: 'active',
      description: 'Matter sensor',
      matterVendorId: null,
      hardwareRevisionCount: 0,
    });
    expect(typeof response.body.id).toBe('string');
    expect(typeof response.body.createdAt).toBe('string');
  });

  it('rejects a malformed code, an empty name and unknown properties', async () => {
    const badCode = await post('/api/admin/products', { code: '1-BAD-CODE', name: 'Nope' });
    expect(badCode.status).toBe(400);
    expect(badCode.body.message).toMatch(/code/i);

    const emptyName = await post('/api/admin/products', { code: uniqueCode('B'), name: '   ' });
    expect(emptyName.status).toBe(400);

    const extra = await post('/api/admin/products', { code: uniqueCode('B'), name: 'Nope', status: 'active' });
    expect(extra.status).toBe(400);
    expect(extra.body.message).toMatch(/status/i);
  });

  it('rejects a duplicate code and a duplicate slug with 409', async () => {
    const first = await createProduct({ code: 'DUPE1', name: 'Aura Plug' });

    const sameCode = await post('/api/admin/products', { code: 'DUPE1', name: 'Different Name' });
    expect(sameCode.status).toBe(409);

    const sameSlug = await post('/api/admin/products', { code: uniqueCode('C'), name: 'Aura Plug' });
    expect(sameSlug.status).toBe(409);

    // Lower-case input collides too, because the code is canonicalised before the uniqueness check.
    const lowerCaseCode = await post('/api/admin/products', { code: 'dupe1', name: 'Yet Another Name' });
    expect(lowerCaseCode.status).toBe(409);

    expect(first.code).toBe('DUPE1');
  });

  it('keeps the code and slug immutable while allowing name and description edits', async () => {
    const product = await createProduct();

    const renamed = await patch(`/api/admin/products/${product.id}`, { name: '  Aura Sensor Mk II  ', code: 'HACK' });

    // `code` is not a whitelisted update field, so the request is rejected outright.
    expect(renamed.status).toBe(400);

    const valid = await patch(`/api/admin/products/${product.id}`, { name: 'Aura Sensor Mk II', description: 'revised' });
    expect(valid.status).toBe(200);
    expect(valid.body).toMatchObject({ name: 'Aura Sensor Mk II', description: 'revised', code: product.code, slug: product.slug });
  });

  it('moves a product through the active/inactive lifecycle instead of deleting it', async () => {
    const product = await createProduct();

    const deactivated = await patch(`/api/admin/products/${product.id}`, { status: 'inactive' });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.status).toBe('inactive');

    const reactivated = await patch(`/api/admin/products/${product.id}`, { status: 'active' });
    expect(reactivated.body.status).toBe('active');

    const invalid = await patch(`/api/admin/products/${product.id}`, { status: 'deleted' });
    expect(invalid.status).toBe(400);

    // There is no delete route at all.
    const removed = await request(server())
      .delete(`/api/admin/products/${product.id}`)
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken());
    expect(removed.status).toBe(404);
  });

  it('clears a nullable field with an explicit null but leaves an omitted field untouched', async () => {
    const product = await createProduct({ matterVendorId: 4992 });

    const untouched = await patch(`/api/admin/products/${product.id}`, { name: 'Aura Sensor' });
    expect(untouched.body.matterVendorId).toBe(4992);

    const cleared = await patch(`/api/admin/products/${product.id}`, { matterVendorId: null });
    expect(cleared.body.matterVendorId).toBe(null);
  });

  it('rejects an out-of-range Matter vendor id rather than truncating it', async () => {
    const response = await post('/api/admin/products', { code: uniqueCode('D'), name: 'Aura Switch', matterVendorId: 70000 });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/vendor/i);
  });

  it('returns 404 for an unknown or malformed product id', async () => {
    expect((await get('/api/admin/products/deadbeefdeadbeefdeadbeef')).status).toBe(404);
    expect((await get('/api/admin/products/not-an-id')).status).toBe(404);
    expect((await patch('/api/admin/products/not-an-id', { name: 'Nope' })).status).toBe(404);
  });

  it('filters, searches and paginates the product list', async () => {
    await createProduct({ code: 'SRCH1', name: 'Aura Sensor' });
    await createProduct({ code: 'SRCH2', name: 'Aura Plug' });
    const third = await createProduct({ code: 'SRCH3', name: 'Aura Switch' });
    await patch(`/api/admin/products/${third.id}`, { status: 'inactive' });

    const all = await get('/api/admin/products');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body).toMatchObject({ page: 1, pageSize: 25 });
    expect(all.body.items.map((item: { code: string }) => item.code)).toEqual(['SRCH1', 'SRCH2', 'SRCH3']);

    const search = await get('/api/admin/products').query({ search: 'plug' });
    expect(search.body.items.map((item: { code: string }) => item.code)).toEqual(['SRCH2']);

    const active = await get('/api/admin/products').query({ status: 'active' });
    expect(active.body.total).toBe(2);

    const inactive = await get('/api/admin/products').query({ status: 'inactive' });
    expect(inactive.body.items.map((item: { code: string }) => item.code)).toEqual(['SRCH3']);

    const invalid = await get('/api/admin/products').query({ status: 'retired' });
    expect(invalid.status).toBe(400);

    const paged = await get('/api/admin/products').query({ page: 2, pageSize: 2 });
    expect(paged.body).toMatchObject({ page: 2, pageSize: 2, total: 3 });
    expect(paged.body.items).toHaveLength(1);
  });

  it('counts the hardware revisions attached to a product', async () => {
    const product = await createProduct();
    await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });
    await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-B', chip: 'ESP32-S3' });

    const response = await get(`/api/admin/products/${product.id}`);

    expect(response.body.hardwareRevisionCount).toBe(2);
  });

  it('enforces capability boundaries and authentication', async () => {
    const product = await createProduct();

    await login(VIEWER);
    expect((await get('/api/admin/products')).status).toBe(200);
    expect((await get(`/api/admin/products/${product.id}`)).status).toBe(200);
    expect((await post('/api/admin/products', { code: uniqueCode('E'), name: 'Nope' })).status).toBe(403);
    expect((await patch(`/api/admin/products/${product.id}`, { name: 'Nope' })).status).toBe(403);

    cookieJar.clear();
    expect((await get('/api/admin/products')).status).toBe(401);
  });

  it('lets an operator maintain the catalogue, because it is operational data', async () => {
    await login(OPERATOR);

    const created = await post('/api/admin/products', { code: uniqueCode('F'), name: 'Aura Operator Product' });
    expect(created.status).toBe(201);

    expect((await patch(`/api/admin/products/${created.body.id}`, { status: 'inactive' })).status).toBe(200);
  });

  it('records create, update, activate and deactivate in the audit trail', async () => {
    const product = await createProduct();
    await patch(`/api/admin/products/${product.id}`, { name: 'Aura Sensor v2' });
    await patch(`/api/admin/products/${product.id}`, { status: 'inactive' });
    await patch(`/api/admin/products/${product.id}`, { status: 'active' });

    await expectAuditActions(product.id, ['product.create', 'product.update', 'product.deactivate', 'product.activate']);
  });
});

describe('hardware revisions', () => {
  it('creates a revision under a product and returns the resolved product fields', async () => {
    const product = await createProduct();

    const response = await post('/api/admin/hardware-revisions', {
      productId: product.id,
      code: 'rev-a',
      name: 'First spin',
      chip: 'esp32-c6',
      flashSize: 4194304,
      partitionScheme: 'matter-4mb',
      espIdfVersion: 'v5.2.1',
      espMatterVersion: '1.2.0',
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      code: 'REV-A',
      chip: 'esp32-c6',
      flashSize: 4194304,
      active: true,
      manufacturingProfileCount: 0,
    });
  });

  it('rejects an unknown product and a malformed product id', async () => {
    const unknown = await post('/api/admin/hardware-revisions', { productId: 'deadbeefdeadbeefdeadbeef', code: 'REV-A', chip: 'ESP32-C6' });
    expect(unknown.status).toBe(404);

    const malformed = await post('/api/admin/hardware-revisions', { productId: 'nope', code: 'REV-A', chip: 'ESP32-C6' });
    expect(malformed.status).toBe(400);
  });

  it('rejects invalid hardware fields', async () => {
    const product = await createProduct();

    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV A', chip: 'ESP32-C6' })).status).toBe(400);
    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32 C6!' })).status).toBe(400);
    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6', flashSize: -1 })).status).toBe(400);
    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6', flashSize: 1.5 })).status).toBe(
      400,
    );
    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A' })).status).toBe(400);
  });

  it('scopes revision code uniqueness to the product', async () => {
    const first = await createProduct({ code: uniqueCode('G'), name: 'Aura Sensor' });
    const second = await createProduct({ code: uniqueCode('H'), name: 'Aura Plug' });

    expect((await post('/api/admin/hardware-revisions', { productId: first.id, code: 'REV-A', chip: 'ESP32-C6' })).status).toBe(201);

    const duplicate = await post('/api/admin/hardware-revisions', { productId: first.id, code: 'rev-a', chip: 'ESP32-C6' });
    expect(duplicate.status).toBe(409);

    // The same code under a different product is a different revision.
    const otherProduct = await post('/api/admin/hardware-revisions', { productId: second.id, code: 'REV-A', chip: 'ESP32-C6' });
    expect(otherProduct.status).toBe(201);
  });

  it('updates mutable fields and moves through the active lifecycle', async () => {
    const product = await createProduct();
    const created = await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });
    const id = created.body.id as string;

    const updated = await patch(`/api/admin/hardware-revisions/${id}`, {
      chip: 'ESP32-S3',
      partitionScheme: 'matter-8mb',
      espIdfVersion: 'v5.3',
      espMatterVersion: null,
    });

    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ chip: 'ESP32-S3', partitionScheme: 'matter-8mb', espIdfVersion: 'v5.3', espMatterVersion: null });

    // productId and code are immutable.
    expect((await patch(`/api/admin/hardware-revisions/${id}`, { code: 'REV-Z' })).status).toBe(400);
    expect((await patch(`/api/admin/hardware-revisions/${id}`, { productId: 'deadbeefdeadbeefdeadbeef' })).status).toBe(400);

    expect((await patch(`/api/admin/hardware-revisions/${id}`, { active: false })).body.active).toBe(false);
    expect((await patch(`/api/admin/hardware-revisions/${id}`, { active: true })).body.active).toBe(true);
    expect((await patch(`/api/admin/hardware-revisions/${id}`, { active: 'yes' })).status).toBe(400);
  });

  it('filters by product, active state and search text', async () => {
    const sensor = await createProduct({ code: uniqueCode('I'), name: 'Aura Sensor' });
    const plug = await createProduct({ code: uniqueCode('J'), name: 'Aura Plug' });

    const retired = await post('/api/admin/hardware-revisions', { productId: sensor.id, code: 'REV-A', chip: 'ESP32-C6' });
    await post('/api/admin/hardware-revisions', { productId: sensor.id, code: 'REV-B', chip: 'ESP32-S3' });
    await post('/api/admin/hardware-revisions', { productId: plug.id, code: 'REV-A', chip: 'ESP32-C6' });

    // A revision is always created active; retirement is an explicit lifecycle transition.
    await patch(`/api/admin/hardware-revisions/${retired.body.id}`, { active: false });
    expect((await post('/api/admin/hardware-revisions', { productId: sensor.id, code: 'REV-C', chip: 'ESP32-C6', active: false })).status).toBe(400);

    const byProduct = await get('/api/admin/hardware-revisions').query({ productId: sensor.id });
    expect(byProduct.body.total).toBe(2);
    expect(byProduct.body.items.every((item: { productId: string }) => item.productId === sensor.id)).toBe(true);

    const byRevision = await get('/api/admin/hardware-revisions').query({ productId: sensor.id, search: 'REV-B' });
    expect(byRevision.body.items).toHaveLength(1);

    const byActive = await get('/api/admin/hardware-revisions').query({ active: 'true' });
    expect(byActive.body.total).toBe(2);

    expect((await get('/api/admin/hardware-revisions').query({ active: 'maybe' })).status).toBe(400);
    expect((await get('/api/admin/hardware-revisions').query({ productId: 'not-an-id' })).status).toBe(400);
    expect((await get('/api/admin/hardware-revisions/deadbeefdeadbeefdeadbeef')).status).toBe(404);
  });

  it('enforces capability boundaries', async () => {
    const product = await createProduct();
    const created = await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });

    await login(VIEWER);
    expect((await get('/api/admin/hardware-revisions')).status).toBe(200);
    expect((await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-B', chip: 'ESP32-C6' })).status).toBe(403);
    expect((await patch(`/api/admin/hardware-revisions/${created.body.id}`, { active: false })).status).toBe(403);
  });

  it('records revision mutations in the audit trail', async () => {
    const product = await createProduct();
    const created = await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });
    await patch(`/api/admin/hardware-revisions/${created.body.id}`, { chip: 'ESP32-S3' });
    await patch(`/api/admin/hardware-revisions/${created.body.id}`, { active: false });

    await expectAuditActions(created.body.id as string, ['hardwareRevision.create', 'hardwareRevision.update', 'hardwareRevision.deactivate']);
  });
});

describe('manufacturing profiles', () => {
  const createProductAndRevision = async () => {
    const product = await createProduct();
    const revision = await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });

    expect(revision.status).toBe(201);
    return { product, revision: revision.body as { id: string; code: string } };
  };

  it('creates a profile for a product/revision pair and returns the resolved names', async () => {
    const { product, revision } = await createProductAndRevision();

    const response = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      description: 'Main production line',
      provisioningProvider: 'ESP-Matter',
      firmwareReference: { device: 'aura-sensor', hardwareRevision: 'rev-a', filename: 'aura-sensor-1.0.0.bin' },
      matter: { vendorId: 4992, productId: 32768, deviceType: 263 },
      tooling: { espIdfVersion: 'v5.2.1', espMatterVersion: '1.2.0' },
      commissioning: { discriminatorMode: 'random', passcodeMode: 'random' },
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      productId: product.id,
      productCode: product.code,
      hardwareRevisionId: revision.id,
      hardwareRevisionCode: revision.code,
      name: 'Factory default',
      provisioningProvider: 'esp-matter',
      firmwareReference: { device: 'aura-sensor', hardwareRevision: 'rev-a', filename: 'aura-sensor-1.0.0.bin' },
      matter: { vendorId: 4992, productId: 32768, deviceType: 263 },
      tooling: { espIdfVersion: 'v5.2.1', espMatterVersion: '1.2.0' },
      commissioning: { discriminatorMode: 'random', passcodeMode: 'random' },
      active: true,
    });
  });

  it('rejects a hardware revision that belongs to a different product', async () => {
    const first = await createProduct({ code: uniqueCode('K'), name: 'Aura Sensor' });
    const second = await createProduct({ code: uniqueCode('L'), name: 'Aura Plug' });
    const revision = await post('/api/admin/hardware-revisions', { productId: second.id, code: 'REV-A', chip: 'ESP32-C6' });

    const response = await post('/api/admin/manufacturing-profiles', {
      productId: first.id,
      hardwareRevisionId: revision.body.id,
      name: 'Mismatched',
      provisioningProvider: 'esptool',
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/different product/i);
    expect(await mongoose.connection.collection('manufacturingprofiles').countDocuments()).toBe(0);
  });

  it('rejects unknown parent ids and malformed input', async () => {
    const { product } = await createProductAndRevision();

    expect(
      (
        await post('/api/admin/manufacturing-profiles', {
          productId: 'deadbeefdeadbeefdeadbeef',
          hardwareRevisionId: 'deadbeefdeadbeefdeadbeef',
          name: 'Ghost',
          provisioningProvider: 'esptool',
        })
      ).status,
    ).toBe(404);

    expect(
      (await post('/api/admin/manufacturing-profiles', { productId: product.id, name: 'No revision', provisioningProvider: 'esptool' })).status,
    ).toBe(400);
    expect(
      (
        await post('/api/admin/manufacturing-profiles', {
          productId: product.id,
          hardwareRevisionId: 'nope',
          name: 'Bad id',
          provisioningProvider: 'esptool',
        })
      ).status,
    ).toBe(400);
  });

  it('rejects a provisioning provider that could be read as a command', async () => {
    const { product, revision } = await createProductAndRevision();

    for (const provider of ['/bin/sh', 'esptool; rm -rf /', '$(whoami)']) {
      const response = await post('/api/admin/manufacturing-profiles', {
        productId: product.id,
        hardwareRevisionId: revision.id,
        name: 'Suspicious',
        provisioningProvider: provider,
      });

      expect(response.status).toBe(400);
    }
  });

  it('refuses to persist a traversal string in the firmware reference', async () => {
    const { product, revision } = await createProductAndRevision();

    const response = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Traversal',
      provisioningProvider: 'esptool',
      firmwareReference: { device: '../../etc', hardwareRevision: 'REV-A', filename: 'passwd' },
    });

    expect(response.status).toBe(400);
    expect(await mongoose.connection.collection('manufacturingprofiles').countDocuments()).toBe(0);
  });

  it('rejects out-of-range Matter identifiers and unknown commissioning modes', async () => {
    const { product, revision } = await createProductAndRevision();
    const base = { productId: product.id, hardwareRevisionId: revision.id, provisioningProvider: 'esptool' };

    expect((await post('/api/admin/manufacturing-profiles', { ...base, name: 'Vendor range', matter: { vendorId: 70000 } })).status).toBe(400);
    expect((await post('/api/admin/manufacturing-profiles', { ...base, name: 'Product range', matter: { productId: -1 } })).status).toBe(400);
    expect((await post('/api/admin/manufacturing-profiles', { ...base, name: 'Device type range', matter: { deviceType: 99999 } })).status).toBe(400);
    expect(
      (await post('/api/admin/manufacturing-profiles', { ...base, name: 'Mode', commissioning: { discriminatorMode: 'sequential' } })).status,
    ).toBe(400);
    expect((await post('/api/admin/manufacturing-profiles', { ...base, name: 'Incomplete', firmwareReference: { device: 'a' } })).status).toBe(400);
  });

  it('scopes name uniqueness to the product/revision pair', async () => {
    const { product, revision } = await createProductAndRevision();
    const payload = { productId: product.id, hardwareRevisionId: revision.id, name: 'Factory default', provisioningProvider: 'esptool' };

    expect((await post('/api/admin/manufacturing-profiles', payload)).status).toBe(201);
    expect((await post('/api/admin/manufacturing-profiles', payload)).status).toBe(409);

    // A second profile for the same revision under a different name is normal (a rework variant).
    expect((await post('/api/admin/manufacturing-profiles', { ...payload, name: 'Rework variant' })).status).toBe(201);
  });

  it('updates sections wholesale, clears them with null, and keeps omitted ones untouched', async () => {
    const { product, revision } = await createProductAndRevision();
    const created = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
      matter: { vendorId: 4992, productId: 1, deviceType: 263 },
      tooling: { espIdfVersion: 'v5.2.1' },
    });

    const untouched = await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { description: 'updated' });
    expect(untouched.body.matter).toMatchObject({ vendorId: 4992, productId: 1, deviceType: 263 });
    expect(untouched.body.tooling).toMatchObject({ espIdfVersion: 'v5.2.1' });

    const replaced = await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { tooling: { espMatterVersion: '1.3.0' } });
    expect(replaced.body.tooling).toEqual({ espIdfVersion: null, espMatterVersion: '1.3.0' });

    const cleared = await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { matter: null });
    expect(cleared.body.matter).toEqual({ vendorId: null, productId: null, deviceType: null });
    expect(cleared.body.firmwareReference).toBe(null);
  });

  it('ignores a rename onto itself but rejects a collision with a sibling profile', async () => {
    const { product, revision } = await createProductAndRevision();
    const base = { productId: product.id, hardwareRevisionId: revision.id, provisioningProvider: 'esptool' };
    const first = await post('/api/admin/manufacturing-profiles', { ...base, name: 'Factory default' });
    const second = await post('/api/admin/manufacturing-profiles', { ...base, name: 'Rework variant' });

    expect((await patch(`/api/admin/manufacturing-profiles/${first.body.id}`, { name: 'Factory default' })).status).toBe(200);
    expect((await patch(`/api/admin/manufacturing-profiles/${first.body.id}`, { name: 'Rework variant' })).status).toBe(409);
    expect((await patch(`/api/admin/manufacturing-profiles/${second.body.id}`, { name: 'Second line' })).status).toBe(200);
  });

  it('moves through the active lifecycle without deleting', async () => {
    const { product, revision } = await createProductAndRevision();
    const created = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
    });

    expect((await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { active: false })).body.active).toBe(false);
    expect((await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { active: true })).body.active).toBe(true);

    const removed = await request(server())
      .delete(`/api/admin/manufacturing-profiles/${created.body.id}`)
      .set('Cookie', cookieHeader())
      .set('X-CSRF-Token', csrfToken());
    expect(removed.status).toBe(404);
  });

  it('filters by product, hardware revision and active state', async () => {
    const { product, revision } = await createProductAndRevision();
    const secondProduct = await createProduct({ code: uniqueCode('M'), name: 'Aura Plug' });
    const secondRevision = await post('/api/admin/hardware-revisions', { productId: secondProduct.id, code: 'REV-A', chip: 'ESP32-C6' });

    await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'A',
      provisioningProvider: 'esptool',
    });
    const retired = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'B',
      provisioningProvider: 'esptool',
    });
    await patch(`/api/admin/manufacturing-profiles/${retired.body.id}`, { active: false });
    await post('/api/admin/manufacturing-profiles', {
      productId: secondProduct.id,
      hardwareRevisionId: secondRevision.body.id,
      name: 'C',
      provisioningProvider: 'esp-matter',
    });

    expect((await get('/api/admin/manufacturing-profiles').query({ productId: product.id })).body.total).toBe(2);
    expect((await get('/api/admin/manufacturing-profiles').query({ hardwareRevisionId: revision.id })).body.total).toBe(2);
    expect((await get('/api/admin/manufacturing-profiles').query({ productId: product.id, active: 'false' })).body.items).toHaveLength(1);
    expect((await get('/api/admin/manufacturing-profiles').query({ search: 'esp-matter' })).body.items).toHaveLength(1);

    expect((await get('/api/admin/manufacturing-profiles').query({ productId: 'nope' })).status).toBe(400);
    expect((await get('/api/admin/manufacturing-profiles').query({ hardwareRevisionId: 'nope' })).status).toBe(400);
    expect((await get('/api/admin/manufacturing-profiles').query({ active: 'sometimes' })).status).toBe(400);
    expect((await get('/api/admin/manufacturing-profiles/deadbeefdeadbeefdeadbeef')).status).toBe(404);
  });

  it('never serialises credential material and stores no secret fields', async () => {
    const { product, revision } = await createProductAndRevision();

    const response = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
      passcode: 123456789,
      discriminator: 3840,
      privateKey: 'SECRET-KEY-MATERIAL',
    });

    // Unknown properties are rejected outright rather than silently dropped.
    expect(response.status).toBe(400);

    const body = JSON.stringify((await get('/api/admin/manufacturing-profiles')).body);
    expect(body).not.toMatch(/passcode|spake|privateKey|discriminator":\s*\d{4}/);
  });

  it('enforces capability boundaries', async () => {
    const { product, revision } = await createProductAndRevision();
    const created = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
    });

    await login(VIEWER);
    expect((await get('/api/admin/manufacturing-profiles')).status).toBe(200);
    expect(
      (
        await post('/api/admin/manufacturing-profiles', {
          productId: product.id,
          hardwareRevisionId: revision.id,
          name: 'Denied',
          provisioningProvider: 'esptool',
        })
      ).status,
    ).toBe(403);
    expect((await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { active: false })).status).toBe(403);
  });

  it('records profile mutations in the audit trail', async () => {
    const { product, revision } = await createProductAndRevision();
    const created = await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
    });
    await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { description: 'updated' });
    await patch(`/api/admin/manufacturing-profiles/${created.body.id}`, { active: false });

    await expectAuditActions(created.body.id as string, [
      'manufacturingProfile.create',
      'manufacturingProfile.update',
      'manufacturingProfile.deactivate',
    ]);
  });

  it('counts profiles on the revision view so the dependency is visible', async () => {
    const { product, revision } = await createProductAndRevision();
    await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
    });

    const response = await get(`/api/admin/hardware-revisions/${revision.id}`);

    expect(response.body.manufacturingProfileCount).toBe(1);
  });
});

describe('domain record hygiene', () => {
  it('never exposes Mongo internals such as _id or __v', async () => {
    const product = await createProduct();
    const revision = await post('/api/admin/hardware-revisions', { productId: product.id, code: 'REV-A', chip: 'ESP32-C6' });
    await post('/api/admin/manufacturing-profiles', {
      productId: product.id,
      hardwareRevisionId: revision.body.id,
      name: 'Factory default',
      provisioningProvider: 'esptool',
    });

    for (const path of ['/api/admin/products', '/api/admin/hardware-revisions', '/api/admin/manufacturing-profiles']) {
      const body = JSON.stringify((await get(path)).body);

      expect(body).not.toContain('"_id"');
      expect(body).not.toContain('"__v"');
    }
  });
});
