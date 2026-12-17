import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { UsersService } from '@/modules/users/users.service';
import { createTestApp, type TestAppHandle } from '../helpers/createTestApp';
import { startTestPostgres, type StartedTestPostgres } from '../helpers/postgresContainer';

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

describe('M14–M17 Matter Identities, Onboarding Assets, Label Studio & Commissioning (PostgreSQL integration)', () => {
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

    const dbService = handle.app.get(DatabaseService);
    await dbService.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'matter-ops@aura.test',
      name: 'Matter Operator',
      role: 'operator',
      password: 'correct-horse-battery-staple',
      update: false,
    });

    const loginRes = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'matter-ops@aura.test', password: 'correct-horse-battery-staple' })
      .expect(200);
    auth = parseAuth(loginRes.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
  });

  const post = (url: string, body: Record<string, unknown> = {}) =>
    request(handle.app.getHttpServer())
      .post(url)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);

  const patch = (url: string, body: Record<string, unknown> = {}) =>
    request(handle.app.getHttpServer())
      .patch(url)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);

  const put = (url: string, body: Record<string, unknown> = {}) =>
    request(handle.app.getHttpServer())
      .put(url)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);

  const get = (url: string) =>
    request(handle.app.getHttpServer()).get(url).set('Cookie', auth.cookieHeader);

  it('runs end-to-end M14 identity lifecycle, M15 onboarding codecs, M16 label printing & batch print, and M17 commissioning with reconciliation', async () => {
    // Seed product, hardware revision, and two provisioned devices
    const prod = await post('/api/admin/products', {
      code: 'MTR',
      name: 'Aura Matter Bulb',
      matterVendorId: 0xfff1,
    }).expect(201);

    const rev = await post('/api/admin/hardware-revisions', {
      productId: prod.body.id,
      code: 'REV-M1',
      name: 'Matter Rev 1',
      chip: 'esp32c6',
      flashSize: 4 * 1024 * 1024,
    }).expect(201);

    const dev1 = await post('/api/admin/devices', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
    }).expect(201);
    const dev2 = await post('/api/admin/devices', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
    }).expect(201);
    const device1Id = dev1.body.id as string;
    const device2Id = dev2.body.id as string;

    // Record hardware identity + move dev1 to provisioned so it's eligible for commissioning later
    await patch(`/api/admin/devices/${device1Id}`, {
      hardwareIdentity: { macAddress: 'AA:BB:CC:DD:EE:51' },
      status: 'provisioning_ready',
    }).expect(200);
    await patch(`/api/admin/devices/${device1Id}`, { status: 'provisioned' }).expect(200);
    await patch(`/api/admin/devices/${device2Id}`, {
      hardwareIdentity: { macAddress: 'AA:BB:CC:DD:EE:52' },
    }).expect(200);

    // ---- M14: Matter Identity ----
    const id1 = await post('/api/admin/matter-identities', {
      deviceId: device1Id,
      productId: 0x8000,
    }).expect(201);
    const identityId = id1.body.id as string;

    // Selecting production provider -> 503 PRODUCTION_PROVIDER_UNAVAILABLE, marks identity failed (no fallback!)
    const prodIssue = await post(`/api/admin/matter-identities/${identityId}/issue`, {
      provider: 'production',
    }).expect(503);
    expect(prodIssue.body.code).toBe('PRODUCTION_PROVIDER_UNAVAILABLE');

    const afterProdFail = await get(`/api/admin/matter-identities/${identityId}`).expect(200);
    expect(afterProdFail.body.status).toBe('failed');

    // Concurrent double issuance with mock provider -> exactly 1 succeeds (200), other gets 409
    const [issA, issB] = await Promise.all([
      post(`/api/admin/matter-identities/${identityId}/issue`, { provider: 'mock' }),
      post(`/api/admin/matter-identities/${identityId}/issue`, { provider: 'mock' }),
    ]);
    expect([issA.status, issB.status].sort()).toEqual([200, 409]);

    // Verify identity -> self_consistent, chainVerified: false
    const verified = await post(`/api/admin/matter-identities/${identityId}/verify`, {}).expect(200);
    expect(verified.body.status).toBe('verified');
    expect(verified.body.verificationStatus).toBe('self_consistent');
    expect(verified.body.verification.chainVerified).toBe(false);

    // ---- M15: Onboarding Assets ----
    // Non-fixture generation -> honest blocked state
    const blockedGen = await post('/api/admin/onboarding-assets/generate', {
      deviceId: device1Id,
      isTestFixture: false,
    }).expect(201);
    expect(blockedGen.body.blocked).toBe(true);
    expect(blockedGen.body.code).toBe('COMMISSIONING_DATA_BLOCKED');

    // Test fixture generation for dev1 & dev2
    const fix1 = await post('/api/admin/onboarding-assets/generate', {
      deviceId: device1Id,
      isTestFixture: true,
    }).expect(201);
    expect(fix1.body.blocked).toBe(false);
    expect(fix1.body.items).toHaveLength(2);
    const qrAsset1 = fix1.body.items.find((a: { assetKind: string }) => a.assetKind === 'qr_code');
    const manAsset1 = fix1.body.items.find((a: { assetKind: string }) => a.assetKind === 'manual_code');
    expect(qrAsset1.payload).toBe('MT:Y.K9042C00KA0648G00');
    expect(manAsset1.formattedManualCode).toBe('3497-011-2332');

    // Validate both assets via independent decoder
    await post(`/api/admin/onboarding-assets/${qrAsset1.id}/validate`, {}).expect(200);
    await post(`/api/admin/onboarding-assets/${manAsset1.id}/validate`, {}).expect(200);

    const summary1 = await get(`/api/admin/onboarding-assets/summary/${device1Id}`).expect(200);
    expect(summary1.body.readyForLabelPrint).toBe(true);

    // ---- M16: Label Studio & Print Jobs ----
    const templates = await get('/api/admin/label-templates').expect(200);
    expect(templates.body.items.some((t: { templateId: string }) => t.templateId === 'matter-standard-box')).toBe(true);

    // PUT publishes version 2
    const v2 = await put('/api/admin/label-templates/matter-standard-box', {
      svgContent:
        '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="40mm" viewBox="0 0 240 160"><g>{{matter.qr}}</g><text x="100" y="40">{{product.name}}</text><text x="100" y="70">{{matter.manualCode}}</text><text x="100" y="100">{{label.previewWatermark}}</text></svg>',
    }).expect(200);
    expect(v2.body.version).toBe(2);

    // Fixture print without allowTestFixture -> 409
    await post('/api/admin/label-print-jobs', {
      deviceId: device1Id,
      templateId: 'matter-standard-box',
    }).expect(409);

    // Fixture print with allowTestFixture: true -> 201 + watermarkApplied
    const printJob = await post('/api/admin/label-print-jobs', {
      deviceId: device1Id,
      templateId: 'matter-standard-box',
      allowTestFixture: true,
    }).expect(201);
    expect(printJob.body.watermarkApplied).toBe(true);

    // Download SVG artifact with sandbox CSP
    const svgRes = await get(`/api/admin/label-print-jobs/${printJob.body.id}/artifact`).expect(200);
    expect(svgRes.headers['content-type']).toContain('image/svg+xml');
    expect(svgRes.headers['content-security-policy']).toBe('sandbox');
    const svgText = Buffer.isBuffer(svgRes.body) ? svgRes.body.toString('utf8') : svgRes.text;
    expect(svgText).toContain('TEST FIXTURE — NOT FOR PRODUCTION');

    // ★14 Batch print with dev2 missing validated assets -> whole batch fails 409!
    await post('/api/admin/label-print-jobs/batch', {
      deviceIds: [device1Id, device2Id],
      templateId: 'matter-standard-box',
      allowTestFixture: true,
      layout: { columns: 2, rows: 1, gapMm: 4 },
    }).expect(409);

    // Generate + validate dev2 assets, then batch print succeeds for both
    const fix2 = await post('/api/admin/onboarding-assets/generate', {
      deviceId: device2Id,
      isTestFixture: true,
    }).expect(201);
    for (const a of fix2.body.items) {
      await post(`/api/admin/onboarding-assets/${a.id}/validate`, {}).expect(200);
    }

    const batchRes = await post('/api/admin/label-print-jobs/batch', {
      deviceIds: [device1Id, device2Id],
      templateId: 'matter-standard-box',
      allowTestFixture: true,
      layout: { columns: 2, rows: 1, gapMm: 4 },
    }).expect(201);
    expect(batchRes.body.jobs).toHaveLength(2);
    expect(batchRes.body.sheetSvg).toContain('<svg');

    // ---- M17: Matter Commissioning ----
    // Unavailable Home Assistant controller -> 503 CONTROLLER_INTEGRATION_UNAVAILABLE (no session created)
    const haRes = await post('/api/admin/commissioning-sessions', {
      deviceId: device1Id,
      controllerId: 'home-assistant-controller',
    }).expect(503);
    expect(haRes.body.code).toBe('CONTROLLER_INTEGRATION_UNAVAILABLE');

    // Create manual-operator session -> start -> outcome_unknown
    const sess = await post('/api/admin/commissioning-sessions', {
      deviceId: device1Id,
      controllerId: 'manual-operator',
    }).expect(201);
    const sessionId = sess.body.id as string;
    expect(sess.body.sourceType).toBe('operator_recorded');

    await post(`/api/admin/commissioning-sessions/${sessionId}/start`, {}).expect(200);
    await post(`/api/admin/commissioning-sessions/${sessionId}/result`, {
      outcome: 'outcome_unknown',
      notes: 'Power blinked during BLE handoff',
    }).expect(200);

    // outcome_unknown blocks new session creation (409 OUTCOME_REQUIRES_RECONCILIATION)
    const blockedNew = await post('/api/admin/commissioning-sessions', {
      deviceId: device1Id,
      controllerId: 'manual-operator',
    }).expect(409);
    expect(blockedNew.body.code).toBe('OUTCOME_REQUIRES_RECONCILIATION');

    // Reconcile to succeeded with fabricReference -> upserts MatterFabric and updates Device.commissioningStatus ONLY
    const reconciled = await post(`/api/admin/commissioning-sessions/${sessionId}/reconcile`, {
      outcome: 'succeeded',
      notes: 'Confirmed node visible on bench commissioner fabric',
      fabricReference: 'fabric-bench-01',
      nodeReference: 'node-0x0001',
    }).expect(200);
    expect(reconciled.body.status).toBe('succeeded');
    expect(reconciled.body.terminal).toBe(true);

    const fabrics = await get('/api/admin/matter-fabrics').expect(200);
    expect(fabrics.body.items.some((f: { externalReference: string }) => f.externalReference === 'fabric-bench-01')).toBe(
      true,
    );

    const finalDev = await get(`/api/admin/devices/${device1Id}`).expect(200);
    // Device.status MUST remain provisioned (commissioning never mutates Device.status!)
    expect(finalDev.body.status).toBe('provisioned');
    expect(finalDev.body.commissioningStatus).toBe('commissioned');
  });
});
