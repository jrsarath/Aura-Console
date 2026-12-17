import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { RetentionService } from '@/modules/retention/retention.service';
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

describe('M18 Diagnostics & M19 Retention Workers (PostgreSQL integration)', () => {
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
        RATE_LIMIT_DEVICE_PER_MINUTE: '0',
      },
    });

    const dbService = handle.app.get(DatabaseService);
    await dbService.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'fleet-ops@aura.test',
      name: 'Fleet Operator',
      role: 'operator',
      password: 'correct-horse-battery-staple',
      update: false,
    });

    const loginRes = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'fleet-ops@aura.test', password: 'correct-horse-battery-staple' })
      .expect(200);
    auth = parseAuth(loginRes.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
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

  it('ingests device diagnostics, derives fleet health, records operator notes, and runs advisory-locked retention', async () => {
    // Unknown device -> 202 { recorded: false } (avoids enumeration)
    const unknownRes = await request(handle.app.getHttpServer())
      .post('/aura/diagnostics')
      .send({ publicDeviceId: 'NOPE-999999', uptimeSeconds: 10 })
      .expect(202);
    expect(unknownRes.body.recorded).toBe(false);

    // Create product, revision, and device
    const prod = await adminPost('/api/admin/products', {
      code: 'FLT',
      name: 'Aura Fleet Sensor',
    }).expect(201);
    const rev = await adminPost('/api/admin/hardware-revisions', {
      productId: prod.body.id,
      code: 'REV-F1',
      name: 'Fleet Rev 1',
    }).expect(201);
    const dev = await adminPost('/api/admin/devices', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
    }).expect(201);
    const deviceId = dev.body.id as string;
    const publicDeviceId = dev.body.publicDeviceId as string;

    // Submit unauthenticated device check-in with weak Wi-Fi (-90 dBm) and a boot event
    const checkin = await request(handle.app.getHttpServer())
      .post('/aura/diagnostics')
      .send({
        publicDeviceId,
        firmwareVersion: '1.2.3',
        uptimeSeconds: 3600,
        freeHeapBytes: 42000,
        minFreeHeapBytes: 38000,
        rssiDbm: -90,
        resetReason: 'power_on',
        events: [
          {
            category: 'boot',
            severity: 'info',
            message: 'Cold boot complete\u0007',
          },
        ],
      })
      .expect(202);
    expect(checkin.body.recorded).toBe(true);
    expect(checkin.body.eventsRecorded).toBe(1);

    // Operator adds a diagnostic note
    const note = await adminPost(`/api/admin/diagnostics/devices/${deviceId}/events`, {
      message: 'Verified antenna placement on bench',
      severity: 'info',
    }).expect(201);
    expect(note.body.category).toBe('operator_note');
    expect(note.body.trustLevel).toBe('operator');

    // Cross-domain device diagnostics view
    const detail = await adminGet(`/api/admin/diagnostics/devices/${deviceId}`).expect(200);
    expect(detail.body.health.healthStatus).toBe('warning');
    expect(detail.body.health.reasons).toContain('weak_wifi_rssi');
    expect(detail.body.recentEvents).toHaveLength(2);
    // Control char \u0007 was stripped
    expect(
      detail.body.recentEvents.some((e: { message: string }) => e.message === 'Cold boot complete'),
    ).toBe(true);

    // Fleet dashboard query
    const fleet = await adminGet('/api/admin/diagnostics/fleet?healthStatus=warning').expect(200);
    expect(fleet.body.distribution.warning).toBeGreaterThanOrEqual(1);
    expect(fleet.body.items.some((i: { deviceId: string }) => i.deviceId === deviceId)).toBe(true);

    // M19 Retention: 0-day settings delete nothing; future-dated cutoff purges old diagnostic events cleanly
    const retention = handle.app.get(RetentionService);
    expect(await retention.purgeOldDownloads()).toBe(0);
    expect(await retention.purgeOldAuditLogs()).toBe(0);
    expect(await retention.purgeExpiredSessions()).toBe(0);
    const purgedInFuture = await retention.purgeOldDiagnosticEvents(
      new Date(Date.now() + 31 * 86_400_000),
    );
    expect(purgedInFuture).toBe(2);
  });
});
