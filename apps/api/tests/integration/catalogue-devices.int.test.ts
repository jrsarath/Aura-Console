import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { UsersService } from '@/modules/users/users.service';
import { createTestApp, type TestAppHandle } from '../helpers/create-test-app';
import { startTestPostgres, type StartedTestPostgres } from '../helpers/postgres-container';

interface AuthSession {
  cookieHeader: string;
  csrfToken: string;
}

function parseAuth(setCookie: string[] | string | undefined): AuthSession {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  let session = '';
  let csrf = '';
  let csrfToken = '';
  for (const raw of list) {
    const pair = raw.split(';')[0] ?? '';
    if (pair.startsWith('aura_session=')) session = pair;
    if (pair.startsWith('aura_csrf=')) {
      csrf = pair;
      csrfToken = decodeURIComponent(pair.slice('aura_csrf='.length));
    }
  }
  return { cookieHeader: [session, csrf].filter(Boolean).join('; '), csrfToken };
}

describe('M4 Product Catalogue & M5 Physical Units (PostgreSQL integration)', () => {
  let pg: StartedTestPostgres;
  let handle: TestAppHandle;
  let auth: AuthSession;
  const ORIGIN = 'http://localhost:5173';

  beforeAll(async () => {
    pg = await startTestPostgres();
    handle = await createTestApp({
      env: {
        DATABASE_URL: pg.databaseUrl,
        SCRYPT_COST: '16384',
        ADMIN_ALLOWED_ORIGINS: ORIGIN,
        RATE_LIMIT_ADMIN_PER_MINUTE: '0',
      },
    });
    const db = handle.app.get(DatabaseService);
    await db.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'ops@aura.local',
      name: 'Ops User',
      role: 'operator',
      password: 'operator-secure-password-123',
      update: false,
    });

    const login = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'ops@aura.local', password: 'operator-secure-password-123' });
    auth = parseAuth(login.headers['set-cookie']);
  }, 60_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
  });

  const authedPost = (path: string) =>
    request(handle.app.getHttpServer())
      .post(path)
      .set('Cookie', auth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', auth.csrfToken);

  const authedPatch = (path: string) =>
    request(handle.app.getHttpServer())
      .patch(path)
      .set('Cookie', auth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', auth.csrfToken);

  const authedGet = (path: string) =>
    request(handle.app.getHttpServer()).get(path).set('Cookie', auth.cookieHeader);

  it('enforces product, hardware revision, and manufacturing profile invariants', async () => {
    // Product creation normalizes code to uppercase and derives slug
    const prod1 = await authedPost('/api/admin/products').send({
      code: 'aura5',
      name: 'Aura Switch 5',
      matterVendorId: 0xfff1,
    });
    expect(prod1.status).toBe(201);
    expect(prod1.body.code).toBe('AURA5');
    expect(prod1.body.slug).toBe('aura-switch-5');

    // Immutable code rejected on PATCH -> 400 IMMUTABLE_FIELD
    const badPatch = await authedPatch(`/api/admin/products/${prod1.body.id}`).send({ code: 'NEW1' });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.code).toBe('IMMUTABLE_FIELD');

    // Second product for parent-mismatch test
    const prod2 = await authedPost('/api/admin/products').send({
      code: 'aurs',
      name: 'Aura Sensor',
    });
    expect(prod2.status).toBe(201);

    // Hardware revision under prod1
    const rev1 = await authedPost('/api/admin/hardware-revisions').send({
      productId: prod1.body.id,
      code: 'rev-a',
      name: 'Revision A',
      chip: 'ESP32-C6',
      flashSize: 4 * 1024 * 1024,
    });
    expect(rev1.status).toBe(201);
    expect(rev1.body.code).toBe('REV-A');

    // Profile with mismatched productId & hardwareRevisionId -> 400 PARENT_MISMATCH
    const mismatchedProfile = await authedPost('/api/admin/manufacturing-profiles').send({
      productId: prod2.body.id,
      hardwareRevisionId: rev1.body.id,
      name: 'Wrong Parent',
    });
    expect(mismatchedProfile.status).toBe(400);
    expect(mismatchedProfile.body.code).toBe('PARENT_MISMATCH');

    // Profile with forbidden secret field -> 400 VALIDATION_FAILED (forbidNonWhitelisted)
    const secretProfile = await authedPost('/api/admin/manufacturing-profiles').send({
      productId: prod1.body.id,
      hardwareRevisionId: rev1.body.id,
      name: 'Leaky Profile',
      passcode: 20202021,
    });
    expect(secretProfile.status).toBe(400);
    expect(secretProfile.body.code).toBe('VALIDATION_FAILED');

    // Valid profile + wholesale nested clear with null
    const prof = await authedPost('/api/admin/manufacturing-profiles').send({
      productId: prod1.body.id,
      hardwareRevisionId: rev1.body.id,
      name: 'Bench Default',
      provisioningProvider: 'esp-matter',
      matter: { vendorId: 0xfff1, productId: 0x8000 },
      espMatter: { credentialProfile: 'development' },
    });
    expect(prof.status).toBe(201);
    expect(prof.body.matter.vendorId).toBe(0xfff1);

    const cleared = await authedPatch(`/api/admin/manufacturing-profiles/${prof.body.id}`).send({
      matter: null,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.matter).toBeNull();
  });

  it('mints 50 concurrent devices atomically, enforces write-once identity, lifecycle ladder, bulk import, and timeline', async () => {
    const prod = await authedPost('/api/admin/products').send({
      code: 'conc',
      name: 'Concurrency Switch',
    });
    expect(prod.status).toBe(201);

    const rev = await authedPost('/api/admin/hardware-revisions').send({
      productId: prod.body.id,
      code: 'r1',
      name: 'Rev 1',
    });
    expect(rev.status).toBe(201);

    const batch = await authedPost('/api/admin/manufacturing-batches').send({
      code: 'b-001',
      name: 'Pilot Batch',
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
    });
    expect(batch.status).toBe(201);
    expect(batch.body.code).toBe('B-001');
    expect(batch.body.deviceCount).toBe(0);

    // 50 concurrent device registrations -> 50 unique sequential IDs
    const responses = await Promise.all(
      Array.from({ length: 50 }, () =>
        authedPost('/api/admin/devices').send({
          productId: prod.body.id,
          hardwareRevisionId: rev.body.id,
          manufacturingBatchId: batch.body.id,
        }),
      ),
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    const publicIds = responses.map((r) => r.body.publicDeviceId as string).sort();
    expect(new Set(publicIds).size).toBe(50);
    expect(publicIds[0]).toBe('CONC-000001');
    expect(publicIds[49]).toBe('CONC-000050');

    // Batch deviceCount is derived accurately
    const batchAfter = await authedGet(`/api/admin/manufacturing-batches/${batch.body.id}`);
    expect(batchAfter.body.deviceCount).toBe(50);

    // Lookup by 12-char publicDeviceId works
    const firstDevice = await authedGet('/api/admin/devices/CONC-000001');
    expect(firstDevice.status).toBe(200);
    expect(firstDevice.body.publicDeviceId).toBe('CONC-000001');

    // Write-once MAC address + IDENTITY_CONFLICT on overwrite
    const setMac = await authedPatch('/api/admin/devices/CONC-000001').send({
      hardwareIdentity: { macAddress: 'AA-BB-CC-DD-EE-01' },
    });
    expect(setMac.status).toBe(200);
    expect(setMac.body.hardwareIdentity.macAddress).toBe('aa:bb:cc:dd:ee:01');

    const overwriteMac = await authedPatch('/api/admin/devices/CONC-000001').send({
      hardwareIdentity: { macAddress: 'aa:bb:cc:dd:ee:02' },
    });
    expect(overwriteMac.status).toBe(409);
    expect(overwriteMac.body.code).toBe('IDENTITY_CONFLICT');

    // Transition registered -> provisioning_ready locks serialNumber edits
    const toReady = await authedPatch('/api/admin/devices/CONC-000001').send({
      status: 'provisioning_ready',
    });
    expect(toReady.status).toBe(200);

    const editSerialLocked = await authedPatch('/api/admin/devices/CONC-000001').send({
      serialNumber: 'SN-LATE',
    });
    expect(editSerialLocked.status).toBe(409);

    // Illegal jump provisioning_ready -> ready rejected
    const illegalJump = await authedPatch('/api/admin/devices/CONC-000001').send({
      status: 'ready',
    });
    expect(illegalJump.status).toBe(409);
    expect(illegalJump.body.code).toBe('INVALID_TRANSITION');

    // Retire is terminal & immutable (idempotent re-retire succeeds)
    expect((await authedPatch('/api/admin/devices/CONC-000001').send({ status: 'retired' })).status).toBe(200);
    expect((await authedPatch('/api/admin/devices/CONC-000001').send({ status: 'retired' })).status).toBe(200);
    expect((await authedPatch('/api/admin/devices/CONC-000001').send({ status: 'registered' })).status).toBe(409);

    // ★10 Bulk import dry-run does not consume sequences, commit creates devices
    const dryRun = await authedPost(`/api/admin/manufacturing-batches/${batch.body.id}/devices/import?dryRun=true`).send({
      devices: [{ serialNumber: 'SN-100' }, { serialNumber: 'SN-101' }],
    });
    expect(dryRun.status).toBe(201);
    expect(dryRun.body.dryRun).toBe(true);
    expect(dryRun.body.devices[0].publicDeviceId).toBe('CONC-000051');

    const committed = await authedPost(`/api/admin/manufacturing-batches/${batch.body.id}/devices/import`).send({
      devices: [{ serialNumber: 'SN-100' }, { serialNumber: 'SN-101' }],
    });
    expect(committed.status).toBe(201);
    expect(committed.body.dryRun).toBe(false);
    expect(committed.body.devices[0].publicDeviceId).toBe('CONC-000051');
    expect(committed.body.devices[1].serialNumber).toBe('SN-101');

    // ★9 Timeline returns audit trail for the device
    const timeline = await authedGet('/api/admin/devices/CONC-000001/timeline');
    expect(timeline.status).toBe(200);
    expect(timeline.body.items.length).toBeGreaterThanOrEqual(3);
  });
});
