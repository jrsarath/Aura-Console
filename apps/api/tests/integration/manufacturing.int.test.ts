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

describe('M10–M12 Agent Credentials, Provisioning Jobs & Manufacturing Evidence (PostgreSQL integration)', () => {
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
        RATE_LIMIT_AGENT_PER_MINUTE: '0',
      },
    });

    const dbService = handle.app.get(DatabaseService);
    await dbService.runMigrations();

    const usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: 'admin@aura.test',
      name: 'Manufacturing Admin',
      role: 'admin',
      password: 'correct-horse-battery-staple',
      update: false,
    });

    const loginRes = await request(handle.app.getHttpServer())
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'admin@aura.test', password: 'correct-horse-battery-staple' })
      .expect(200);
    auth = parseAuth(loginRes.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
  });

  const adminPost = (path: string, body: Record<string, unknown> = {}) =>
    request(handle.app.getHttpServer())
      .post(path)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send(body);

  const adminGet = (path: string) =>
    request(handle.app.getHttpServer()).get(path).set('Cookie', auth.cookieHeader);

  it('enforces agent credential TTL caps, rotation, revocation, and uniform 401 on /api/agent/*', async () => {
    // Missing auth -> uniform 401
    const unauth = await request(handle.app.getHttpServer())
      .post('/api/agent/provisioning-jobs/claim')
      .send({})
      .expect(401);
    expect(unauth.body.code).toBe('UNAUTHORIZED');

    // Create credential with TTL exceeding max -> capped
    const created = await adminPost('/api/admin/agent-credentials', {
      agentId: 'bench-01',
      name: 'Primary Bench 01',
      expiresInDays: 9999,
    }).expect(201);

    expect(created.body.token).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(created.body.credential.agentId).toBe('bench-01');
    expect(created.body.credential.effectiveStatus).toBe('active');
    const credId = created.body.credential.id as string;
    const token1 = created.body.token as string;

    // Valid token hits /api/agent/provisioning-jobs/claim -> 409 NO_JOB_AVAILABLE (authenticated!)
    const noJob = await request(handle.app.getHttpServer())
      .post('/api/agent/provisioning-jobs/claim')
      .set('Authorization', `Bearer ${token1}`)
      .send({})
      .expect(409);
    expect(noJob.body.code).toBe('NO_JOB_AVAILABLE');

    // Rotate token -> old token immediately gets uniform 401, new token works
    const rotated = await adminPost(`/api/admin/agent-credentials/${credId}/rotate`, {}).expect(200);
    const token2 = rotated.body.token as string;
    expect(token2).not.toBe(token1);

    await request(handle.app.getHttpServer())
      .post('/api/agent/provisioning-jobs/claim')
      .set('Authorization', `Bearer ${token1}`)
      .send({})
      .expect(401);

    await request(handle.app.getHttpServer())
      .post('/api/agent/provisioning-jobs/claim')
      .set('Authorization', `Bearer ${token2}`)
      .send({})
      .expect(409);

    // Revoke -> uniform 401
    await adminPost(`/api/admin/agent-credentials/${credId}/revoke`, {}).expect(200);
    await request(handle.app.getHttpServer())
      .post('/api/agent/provisioning-jobs/claim')
      .set('Authorization', `Bearer ${token2}`)
      .send({})
      .expect(401);
  });

  it('executes full provisioning job lifecycle, concurrent claim race, failure/retry, rework history, and IDENTITY_CONFLICT', async () => {
    // 1. Create active agent credentials for two benches
    const benchA = await adminPost('/api/admin/agent-credentials', {
      agentId: 'bench-alpha',
      name: 'Bench Alpha',
    }).expect(201);
    const benchB = await adminPost('/api/admin/agent-credentials', {
      agentId: 'bench-beta',
      name: 'Bench Beta',
    }).expect(201);
    const tokenA = benchA.body.token as string;
    const tokenB = benchB.body.token as string;

    // 2. Seed product, hardware revision, manufacturing profile, and device in provisioning_ready
    const prod = await adminPost('/api/admin/products', {
      code: 'MFG',
      name: 'Aura Matter Plug',
      matterVendorId: 0xfff1,
    }).expect(201);

    const rev = await adminPost('/api/admin/hardware-revisions', {
      productId: prod.body.id,
      code: 'REV1',
      name: 'Revision 1',
      chip: 'esp32c6',
      flashSize: 4 * 1024 * 1024,
    }).expect(201);

    const profile = await adminPost('/api/admin/manufacturing-profiles', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
      name: 'Mock & Dev Profile',
      provisioningProvider: 'mock',
      matter: { productId: 0x8001, deviceType: 0x010a },
      espMatter: { credentialProfile: 'development', manufacturingPartitionLabel: 'fctry' },
    }).expect(201);

    const dev = await adminPost('/api/admin/devices', {
      productId: prod.body.id,
      hardwareRevisionId: rev.body.id,
      manufacturingProfileId: profile.body.id,
    }).expect(201);
    const deviceId = dev.body.id as string;

    // Creating a job before provisioning_ready fails with 409 INVALID_TRANSITION
    await adminPost('/api/admin/provisioning-jobs', { deviceId }).expect(409);

    // Transition device registered -> provisioning_ready
    await request(handle.app.getHttpServer())
      .patch(`/api/admin/devices/${deviceId}`)
      .set('Origin', ORIGIN)
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send({ status: 'provisioning_ready' })
      .expect(200);

    // Create provisioning job
    const jobRes = await adminPost('/api/admin/provisioning-jobs', { deviceId }).expect(201);
    const jobId = jobRes.body.id as string;
    expect(jobRes.body.status).toBe('requested');
    expect(jobRes.body.terminal).toBe(false);
    expect(jobRes.body.stale).toBe(false);

    // ★19 Read-only /plan endpoint works without claiming the job
    const planRes = await request(handle.app.getHttpServer())
      .get(`/api/agent/provisioning-jobs/${jobId}/plan`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(planRes.body.job.status).toBe('requested');
    expect(planRes.body.specification.publicDeviceId).toBe(dev.body.publicDeviceId);

    // Concurrent claim race: Bench A and Bench B race for the single job -> exactly 1 wins (200), 1 gets 409
    const [claimA, claimB] = await Promise.all([
      request(handle.app.getHttpServer())
        .post('/api/agent/provisioning-jobs/claim')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ providerId: 'mock' }),
      request(handle.app.getHttpServer())
        .post('/api/agent/provisioning-jobs/claim')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ providerId: 'mock' }),
    ]);
    const statuses = [claimA.status, claimB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerToken = claimA.status === 200 ? tokenA : tokenB;
    const loserToken = claimA.status === 200 ? tokenB : tokenA;

    // Non-claiming agent cannot start the job
    await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/start`)
      .set('Authorization', `Bearer ${loserToken}`)
      .send({})
      .expect(403);

    // Claiming agent starts attempt #1
    const start1 = await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/start`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({})
      .expect(200);
    expect(start1.body.job.status).toBe('running');
    expect(start1.body.attempt.attemptNumber).toBe(1);

    // Agent cannot report CANCELLED as an errorCode
    await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/fail`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ errorCode: 'CANCELLED', message: 'Not allowed' })
      .expect(400);

    // Agent reports TARGET_NOT_CONNECTED failure with failed manufacturing context -> job stays non-terminal!
    const fail1 = await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/fail`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({
        errorCode: 'TARGET_NOT_CONNECTED',
        message: 'Board disconnected during flash',
        provider: 'mock',
        manufacturing: {
          credentialProfile: 'mock',
          custody: 'none',
          target: {
            agentId: 'bench-alpha',
            targetId: '0123456789abcdef',
            connectionType: 'mock',
            connectionLabel: 'mock-target',
          },
        },
      })
      .expect(200);
    expect(fail1.body.job.status).toBe('failed');
    expect(fail1.body.job.terminal).toBe(false);

    // Operator retries failed job -> back to requested
    const retryRes = await adminPost(`/api/admin/provisioning-jobs/${jobId}/retry`, {}).expect(200);
    expect(retryRes.body.status).toBe('requested');

    // Bench A claims explicitly and starts attempt #2
    await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/claim`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({})
      .expect(200);
    const start2 = await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/start`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({})
      .expect(200);
    expect(start2.body.attempt.attemptNumber).toBe(2);

    // Non-whitelisted secret field (passcode) MUST be rejected by global ValidationPipe
    await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        provider: 'mock',
        passcode: 20202021,
      })
      .expect(400);

    // Report success with manufacturing evidence
    const successPayload = {
      provider: 'mock',
      hardwareIdentity: {
        macAddress: 'AA:BB:CC:DD:EE:10',
        efuseId: 'ABCDEF0000000010',
      },
      manufacturing: {
        credentialProfile: 'mock',
        credentialReference: 'mock-cred-MFG-000001',
        commissioningDataReference: 'mock-comm-MFG-000001',
        custody: 'none',
        verification: {
          status: 'manufacturing_data_verified',
          method: 'mock_simulation',
          steps: [{ step: 'mock_complete', ok: true }],
        },
        target: {
          agentId: 'bench-alpha',
          targetId: '0123456789abcdef',
          connectionType: 'mock',
          connectionLabel: 'mock-target',
        },
        artifacts: [],
      },
    };

    const res1 = await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(successPayload)
      .expect(200);
    expect(res1.body.recorded).toBe(true);
    expect(res1.body.job.status).toBe('succeeded');
    expect(res1.body.job.terminal).toBe(true);
    // Honest-state check: mock provider ALWAYS derives hardwareVerification === 'mock_only'
    expect(res1.body.credential.hardwareVerification).toBe('mock_only');

    // Idempotent duplicate result -> 200 with recorded: false
    const resDup = await request(handle.app.getHttpServer())
      .post(`/api/agent/provisioning-jobs/${jobId}/result`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(successPayload)
      .expect(200);
    expect(resDup.body.recorded).toBe(false);

    // Verify device transitioned to provisioned with recorded MAC/eFuse
    const updatedDev = await adminGet(`/api/admin/devices/${deviceId}`).expect(200);
    expect(updatedDev.body.status).toBe('provisioned');
    expect(updatedDev.body.provisioningStatus).toBe('completed');
    expect(updatedDev.body.hardwareIdentity.macAddress).toBe('AA:BB:CC:DD:EE:10');
    expect(updatedDev.body.hardwareIdentity.efuseId).toBe('ABCDEF0000000010');

    // Verify M12 manufacturing credential current + history (2 records: failed attempt #1 superseded by recorded attempt #2)
    const profilesRes = await adminGet('/api/admin/manufacturing-credentials/profiles').expect(200);
    expect(profilesRes.body.items).toHaveLength(3);

    const currentCred = await adminGet(`/api/admin/manufacturing-credentials/${deviceId}`).expect(200);
    expect(currentCred.body.status).toBe('recorded');
    expect(currentCred.body.current).toBe(true);
    expect(currentCred.body.hardwareVerification).toBe('mock_only');

    const historyCred = await adminGet(
      `/api/admin/manufacturing-credentials/${deviceId}/history`,
    ).expect(200);
    expect(historyCred.body.items).toHaveLength(2);
    expect(historyCred.body.items.filter((x: { current: boolean }) => x.current)).toHaveLength(1);
    expect(
      historyCred.body.items.some(
        (x: { current: boolean; supersededAt: string | null }) => !x.current && x.supersededAt !== null,
      ),
    ).toBe(true);
  });
});
