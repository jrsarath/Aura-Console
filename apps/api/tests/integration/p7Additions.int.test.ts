import 'reflect-metadata';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { MetricsServerService } from '@/infrastructure/metrics/metricsServer';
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

describe('P7 Additions: ★8 Global Search, ★9 Unified Timeline, ★20 Metrics & ★22 Quarantined Upload', () => {
  let pg: StartedTestPostgres;
  let handle: TestAppHandle;
  let auth: AuthSession;
  let fwDir: string;
  const ORIGIN = 'http://localhost:5173';

  beforeAll(async () => {
    pg = await startTestPostgres();
    fwDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-p7-fw-'));

    handle = await createTestApp({
      env: {
        DATABASE_URL: pg.databaseUrl,
        SCRYPT_COST: '16384',
        ADMIN_ALLOWED_ORIGINS: ORIGIN,
        FIRMWARE_DIR: fwDir,
        RATE_LIMIT_ADMIN_PER_MINUTE: '0',
        RATE_LIMIT_DEVICE_PER_MINUTE: '0',
      },
    });

    const dbService = handle.app.get(DatabaseService);
    await dbService.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'p7-ops@aura.test',
      name: 'P7 Operator',
      role: 'operator',
      password: 'correct-horse-battery-staple',
      update: false,
    });

    const loginRes = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'p7-ops@aura.test', password: 'correct-horse-battery-staple' })
      .expect(200);
    auth = parseAuth(loginRes.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
    if (fwDir && fs.existsSync(fwDir)) {
      fs.rmSync(fwDir, { recursive: true, force: true });
    }
  });

  const adminPost = (url: string, body: Record<string, unknown> = {}) =>
    request(handle.app.getHttpServer())
      .post(url)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);

  const adminGet = (url: string) =>
    request(handle.app.getHttpServer()).get(url).set('Cookie', auth.cookieHeader);

  it('supports ★22 quarantined firmware upload, ★8 global search, ★9 cross-domain timeline, and ★20 Prometheus metrics', async () => {
    // ★22 Quarantined firmware upload
    const payloadBytes = Buffer.from('ESP32-QUARANTINED-UPLOAD-TEST-V1');
    const sha256 = createHash('sha256').update(payloadBytes).digest('hex');

    // Digest mismatch -> 409 ARTIFACT_DIGEST_MISMATCH and quarantine temp cleaned up
    await adminPost('/api/admin/firmwares/upload', {
      deviceSlug: 'switch',
      hardwareSlug: 'rev-a',
      filename: 'switch-1.0.0.bin',
      contentBase64: payloadBytes.toString('base64'),
      expectedSha256: '0'.repeat(64),
    }).expect(409);

    // Valid upload -> 201
    const uploaded = await adminPost('/api/admin/firmwares/upload', {
      deviceSlug: 'switch',
      hardwareSlug: 'rev-a',
      filename: 'switch-1.0.0.bin',
      contentBase64: payloadBytes.toString('base64'),
      expectedSha256: sha256,
    }).expect(201);
    expect(uploaded.body.storageKey).toBe('switch/rev-a/switch-1.0.0.bin');
    expect(uploaded.body.sha256).toBe(sha256);

    // Duplicate overwrite refused -> 409 CONFLICT_DUPLICATE
    await adminPost('/api/admin/firmwares/upload', {
      deviceSlug: 'switch',
      hardwareSlug: 'rev-a',
      filename: 'switch-1.0.0.bin',
      contentBase64: payloadBytes.toString('base64'),
    }).expect(409);

    // ★8 Global search + ★9 Unified timeline
    const prod = await adminPost('/api/admin/products', {
      code: 'SRC',
      name: 'Aura Searchable Dimmer',
    }).expect(201);
    const rev = await adminPost('/api/admin/hardware-revisions', {
      productId: prod.body.id,
      code: 'REV-S1',
      name: 'Search Rev 1',
    }).expect(201);
    const dev = await adminPost('/api/admin/devices', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
    }).expect(201);

    const searchRes = await adminGet(`/api/admin/search?q=${dev.body.publicDeviceId}`).expect(200);
    expect(searchRes.body.devices).toHaveLength(1);
    expect(searchRes.body.devices[0].publicDeviceId).toBe(dev.body.publicDeviceId);

    // Add a diagnostic note and verify ★9 timeline merges audit + diagnostics sources
    await adminPost(`/api/admin/diagnostics/devices/${dev.body.id}/events`, {
      message: 'Bench smoke test OK',
      severity: 'info',
    }).expect(201);

    const timeline = await adminGet(`/api/admin/devices/${dev.body.id}/timeline`).expect(200);
    const sources = new Set(timeline.body.items.map((x: { source: string }) => x.source));
    expect(sources.has('audit')).toBe(true);
    expect(sources.has('diagnostics')).toBe(true);

    // ★20 Prometheus metrics exposition format
    const metricsService = handle.app.get(MetricsServerService);
    const metricsText = await metricsService.renderMetrics();
    expect(metricsText).toContain('aura_process_uptime_seconds');
    expect(metricsText).toContain('aura_provisioning_jobs_active');
    expect(metricsText).toContain('aura_ota_deployments_active');
  });
});
