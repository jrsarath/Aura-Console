import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

describe('M6–M9 Firmware Signing, Artifacts, Releases & OTA Delivery (PostgreSQL integration)', () => {
  let pg: StartedTestPostgres;
  let handle: TestAppHandle;
  let auth: AuthSession;
  let fwDir: string;
  let keyPath: string;
  const ORIGIN = 'http://localhost:5173';

  beforeAll(async () => {
    pg = await startTestPostgres();
    fwDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-p3-fw-'));
    const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-p3-key-'));
    keyPath = path.join(keyDir, 'firmware-signing.pem');

    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    fs.writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), { mode: 0o600 });

    const hwDir = path.join(fwDir, 'switch', 'rev-a');
    fs.mkdirSync(hwDir, { recursive: true });
    fs.writeFileSync(path.join(hwDir, 'aura-switch-1.0.0.bin'), Buffer.from('ESP32-FIRMWARE-IMAGE-V1.0.0'));

    handle = await createTestApp({
      env: {
        DATABASE_URL: pg.databaseUrl,
        SCRYPT_COST: '16384',
        ADMIN_ALLOWED_ORIGINS: ORIGIN,
        FIRMWARE_DIR: fwDir,
        SIGNING_KEY_PATH: keyPath,
        RATE_LIMIT_ADMIN_PER_MINUTE: '0',
        RATE_LIMIT_DEVICE_PER_MINUTE: '0',
      },
    });

    const db = handle.app.get(DatabaseService);
    await db.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'release-ops@aura.local',
      name: 'Release Ops',
      role: 'operator',
      password: 'correct-horse-battery-staple',
      update: false,
    });

    const login = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'release-ops@aura.local', password: 'correct-horse-battery-staple' });
    auth = parseAuth(login.headers['set-cookie']);
  }, 60_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
    fs.rmSync(fwDir, { recursive: true, force: true });
    fs.rmSync(path.dirname(keyPath), { recursive: true, force: true });
  });

  const authedPost = (p: string) =>
    request(handle.app.getHttpServer())
      .post(p)
      .set('Cookie', auth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', auth.csrfToken);

  const authedPatch = (p: string) =>
    request(handle.app.getHttpServer())
      .patch(p)
      .set('Cookie', auth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', auth.csrfToken);

  const authedGet = (p: string) =>
    request(handle.app.getHttpServer()).get(p).set('Cookie', auth.cookieHeader);

  it('executes full import -> sign -> release promotion -> OTA delivery -> version mismatch -> verified success -> tamper detection', async () => {
    const server = handle.app.getHttpServer();

    // 1. Setup Product, Revision, and Device
    const prod = (await authedPost('/api/admin/products').send({ code: 'sw1', name: 'Switch One' })).body;
    const rev = (
      await authedPost('/api/admin/hardware-revisions').send({ productId: prod.id, code: 'rev-a', name: 'Rev A' })
    ).body;
    const device = (
      await authedPost('/api/admin/devices').send({ productId: prod.id, hardwareRevisionId: rev.id })
    ).body;

    // 2. Import artifact (wrong expectedSha256 -> 409, valid -> 201)
    const badDigest = await authedPost('/api/admin/firmware-artifacts/import').send({
      storageKey: 'switch/rev-a/aura-switch-1.0.0.bin',
      expectedSha256: '0'.repeat(64),
    });
    expect(badDigest.status).toBe(409);
    expect(badDigest.body.code).toBe('ARTIFACT_DIGEST_MISMATCH');

    const artifact = (
      await authedPost('/api/admin/firmware-artifacts/import').send({
        storageKey: 'switch/rev-a/aura-switch-1.0.0.bin',
      })
    ).body;
    expect(artifact.signing.state).toBe('unsigned');

    // 3. Create release in draft -> testing -> attempt promotion while unsigned -> 409 RELEASE_NOT_READY
    const release = (
      await authedPost('/api/admin/firmware-releases').send({
        productId: prod.id,
        version: '1.0.0',
        name: 'Initial Stable',
        channel: 'stable',
        artifactId: artifact.id,
        hardwareRevisionIds: [rev.id],
      })
    ).body;
    expect((await authedPatch(`/api/admin/firmware-releases/${release.id}`).send({ status: 'testing' })).status).toBe(200);

    // Editing version outside draft -> 409 IMMUTABLE_FIELD
    expect((await authedPatch(`/api/admin/firmware-releases/${release.id}`).send({ version: '1.0.1' })).status).toBe(409);

    const blockedPromo = await authedPatch(`/api/admin/firmware-releases/${release.id}`).send({ status: 'released' });
    expect(blockedPromo.status).toBe(409);
    expect(blockedPromo.body.code).toBe('RELEASE_NOT_READY');
    expect(blockedPromo.body.details.reasons).toContain('unsigned');

    // 4. Sign firmware, refuse duplicate re-sign (409), verify deep, promote testing -> released
    const signRes = await authedPost('/api/admin/signing/sign').send({
      storageKey: 'switch/rev-a/aura-switch-1.0.0.bin',
    });
    expect(signRes.status).toBe(200);
    expect(fs.existsSync(path.join(fwDir, 'switch/rev-a/aura-switch-1.0.0.bin.sig'))).toBe(true);

    const dupSign = await authedPost('/api/admin/signing/sign').send({
      storageKey: 'switch/rev-a/aura-switch-1.0.0.bin',
    });
    expect(dupSign.status).toBe(409);
    expect(dupSign.body.code).toBe('SIGNATURE_EXISTS');

    const readiness = await authedGet(`/api/admin/firmware-releases/${release.id}/readiness`);
    expect(readiness.body.ready).toBe(true);

    const promoted = await authedPatch(`/api/admin/firmware-releases/${release.id}`).send({ status: 'released' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.releasedAt).toBeTruthy();

    // 5. Device pulls from unauthenticated /aura/** surface (versions + binary download + Range)
    const versions = await request(server).get('/aura/switch/versions');
    expect(versions.status).toBe(200);
    expect(versions.body.revisions[0].files).toContain('aura-switch-1.0.0.bin');

    const dl = await request(server).get('/aura/switch/rev-a');
    expect(dl.status).toBe(200);
    expect(dl.headers['x-firmware-name']).toBe('aura-switch-1.0.0.bin');
    expect(Buffer.from(dl.body).toString('utf8')).toBe('ESP32-FIRMWARE-IMAGE-V1.0.0');

    // 6. Create OTA deployment (second concurrent live deployment -> 409)
    const dep = (
      await authedPost('/api/admin/ota-deployments').send({
        deviceId: device.publicDeviceId,
        firmwareReleaseId: release.id,
      })
    ).body;
    expect(dep.status).toBe('requested');

    const dupDep = await authedPost('/api/admin/ota-deployments').send({
      deviceId: device.publicDeviceId,
      firmwareReleaseId: release.id,
    });
    expect(dupDep.status).toBe(409);

    // 7. Device reports success with WRONG runningVersion -> failed (version_mismatch), device firmware unchanged
    const mismatchReport = await request(server).post('/aura/ota-result').send({
      publicDeviceId: device.publicDeviceId,
      result: 'success',
      runningVersion: '0.9.0',
    });
    expect(mismatchReport.status).toBe(202);
    expect(mismatchReport.body.status).toBe('failed');

    const deviceAfterMismatch = (await authedGet(`/api/admin/devices/${device.publicDeviceId}`)).body;
    expect(deviceAfterMismatch.currentFirmwareReleaseId).toBeNull();

    // 8. Retry deployment -> device reports downloaded -> success with matching runningVersion -> device updated!
    const retried = await authedPost(`/api/admin/ota-deployments/${dep.id}/retry`).send({});
    expect(retried.status).toBe(200);
    expect(retried.body.attemptCount).toBe(2);

    const downloaded = await request(server).post('/aura/ota-result').send({
      publicDeviceId: device.publicDeviceId,
      result: 'downloaded',
    });
    expect(downloaded.body.status).toBe('awaiting_confirmation');

    const verifiedSuccess = await request(server).post('/aura/ota-result').send({
      publicDeviceId: device.publicDeviceId,
      result: 'success',
      runningVersion: '1.0.0',
    });
    expect(verifiedSuccess.body.status).toBe('succeeded');

    const deviceAfterSuccess = (await authedGet(`/api/admin/devices/${device.publicDeviceId}`)).body;
    expect(deviceAfterSuccess.currentFirmwareReleaseId).toBe(release.id);

    // 9. Tamper 1 byte on disk -> deep verify detects artifact_bytes_changed
    fs.writeFileSync(path.join(fwDir, 'switch/rev-a/aura-switch-1.0.0.bin'), Buffer.from('TAMPERED-BYTES-V1.0.0'));
    const tampered = await authedGet(`/api/admin/firmware-artifacts/${artifact.id}`);
    expect(tampered.body.signing.state).toBe('invalid');
    expect(tampered.body.signing.reason).toBe('artifact_bytes_changed');
  });
});
