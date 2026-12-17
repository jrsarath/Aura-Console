import 'reflect-metadata';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { UsersService } from '@/modules/users/users.service';
import { parseCreateAdminArgs } from '../../scripts/create-admin';
import { createTestApp, type TestAppHandle } from '../helpers/create-test-app';
import { startTestPostgres, type StartedTestPostgres } from '../helpers/postgres-container';

interface LoginCookies {
  sessionCookie: string;
  csrfCookie: string;
  csrfToken: string;
  cookieHeader: string;
}

function extractCookies(setCookie: string[] | string | undefined): LoginCookies {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  let sessionCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  for (const raw of list) {
    const pair = raw.split(';')[0] ?? '';
    if (pair.startsWith('aura_session=')) {
      sessionCookie = pair;
    } else if (pair.startsWith('aura_csrf=')) {
      csrfCookie = pair;
      csrfToken = decodeURIComponent(pair.slice('aura_csrf='.length));
    }
  }

  return {
    sessionCookie,
    csrfCookie,
    csrfToken,
    cookieHeader: [sessionCookie, csrfCookie].filter(Boolean).join('; '),
  };
}

describe('M1 Auth/Users/RBAC & M2 Audit Log (PostgreSQL integration)', () => {
  let pg: StartedTestPostgres;
  let handle: TestAppHandle;
  let usersService: UsersService;
  let database: DatabaseService;

  const ORIGIN = 'http://localhost:5173';
  const ADMIN_EMAIL = 'admin@aura.local';
  const ADMIN_PASSWORD = 'correct-horse-battery-staple';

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
    database = handle.app.get(DatabaseService);
    await database.runMigrations();
    usersService = handle.app.get(UsersService);
    await usersService.upsertCliOperator({
      email: ADMIN_EMAIL,
      name: 'Primary Admin',
      role: 'admin',
      password: ADMIN_PASSWORD,
      update: false,
    });
  }, 60_000);

  afterAll(async () => {
    await handle?.app.close();
    await pg?.stop();
  });

  it('rejects password CLI flags in create-admin argument parser', () => {
    expect(() =>
      parseCreateAdminArgs(['--email', 'a@b.c', '--name', 'Admin', '--password', 'secret']),
    ).toThrow(/never be passed as CLI flags/);
  });

  it('authenticates, enforces CSRF & Origin, isolates prefixes, and gates RBAC capabilities', async () => {
    const server = handle.app.getHttpServer();

    const unauthProbe = await request(server).get('/api/admin/does-not-exist');
    expect(unauthProbe.status).toBe(401);

    const loginRes = await request(server)
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe(ADMIN_EMAIL);
    expect(loginRes.body.user.passwordHash).toBeUndefined();
    expect(loginRes.body.capabilities).toContain('users:manage');

    const adminAuth = extractCookies(loginRes.headers['set-cookie']);
    expect(adminAuth.sessionCookie).toContain('aura_session=');
    expect(adminAuth.csrfToken.length).toBeGreaterThan(20);

    const authProbe = await request(server)
      .get('/api/admin/does-not-exist')
      .set('Cookie', adminAuth.cookieHeader);
    expect(authProbe.status).toBe(404);

    const sessRes = await request(server)
      .get('/api/admin/auth/session')
      .set('Cookie', adminAuth.cookieHeader);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.user.email).toBe(ADMIN_EMAIL);

    const noCsrf = await request(server)
      .post('/api/admin/users')
      .set('Cookie', adminAuth.cookieHeader)
      .set('Origin', ORIGIN)
      .send({ email: 'viewer@aura.local', name: 'Read Only', role: 'viewer' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.code).toBe('CSRF_INVALID');

    const badOrigin = await request(server)
      .post('/api/admin/users')
      .set('Cookie', adminAuth.cookieHeader)
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ email: 'viewer@aura.local', name: 'Read Only', role: 'viewer' });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.code).toBe('ORIGIN_REJECTED');

    const createViewer = await request(server)
      .post('/api/admin/users')
      .set('Cookie', adminAuth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ email: 'viewer@aura.local', name: 'Read Only', role: 'viewer' });
    expect(createViewer.status).toBe(201);
    expect(createViewer.body.generatedPassword).toHaveLength(32);
    const viewerId = createViewer.body.user.id as string;

    const selfDisable = await request(server)
      .patch(`/api/admin/users/${loginRes.body.user.id}`)
      .set('Cookie', adminAuth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ status: 'disabled' });
    expect(selfDisable.status).toBe(400);
    expect(selfDisable.body.code).toBe('SELF_MODIFICATION_FORBIDDEN');

    const viewerLogin = await request(server)
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'viewer@aura.local', password: createViewer.body.generatedPassword });
    expect(viewerLogin.status).toBe(200);
    const viewerAuth = extractCookies(viewerLogin.headers['set-cookie']);

    const viewerUsers = await request(server)
      .get('/api/admin/users')
      .set('Cookie', viewerAuth.cookieHeader);
    expect(viewerUsers.status).toBe(403);
    expect(viewerUsers.body.code).toBe('FORBIDDEN');

    const viewerAudit = await request(server)
      .get('/api/admin/audit-logs')
      .set('Cookie', viewerAuth.cookieHeader);
    expect(viewerAudit.status).toBe(403);

    const disableViewer = await request(server)
      .patch(`/api/admin/users/${viewerId}`)
      .set('Cookie', adminAuth.cookieHeader)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ status: 'disabled' });
    expect(disableViewer.status).toBe(200);

    const revokedCheck = await request(server)
      .get('/api/admin/auth/session')
      .set('Cookie', viewerAuth.cookieHeader);
    expect(revokedCheck.status).toBe(401);

    const auditList = await request(server)
      .get('/api/admin/audit-logs')
      .set('Cookie', adminAuth.cookieHeader);
    expect(auditList.status).toBe(200);
    expect(auditList.body.items.length).toBeGreaterThan(0);

    const auditCsv = await request(server)
      .get('/api/admin/audit-logs/export?format=csv')
      .set('Cookie', adminAuth.cookieHeader);
    expect(auditCsv.status).toBe(200);
    expect(auditCsv.headers['content-type']).toContain('text/csv');
    expect(auditCsv.text).toContain('auth.login');

    await expect(
      database.db.execute(sql`UPDATE audit_logs SET action = 'tampered'`),
    ).rejects.toThrow(/append-only/);
    await expect(database.db.execute(sql`DELETE FROM audit_logs`)).rejects.toThrow(/append-only/);
  });

  it('protects last active admin and enforces exponential lockout after 5 failed logins', async () => {
    const server = handle.app.getHttpServer();
    const lockUser = await usersService.create({
      email: 'lockme@aura.local',
      name: 'Lock Test',
      role: 'operator',
      password: 'valid-operator-password-123',
    });

    for (let i = 0; i < 5; i += 1) {
      const fail = await request(server)
        .post('/api/admin/auth/login')
        .set('Origin', ORIGIN)
        .send({ email: lockUser.user.email, password: 'wrong-password-123' });
      expect(fail.status).toBe(401);
      expect(fail.body.code).toBe('INVALID_CREDENTIALS');
    }

    const lockedAttempt = await request(server)
      .post('/api/admin/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: lockUser.user.email, password: 'valid-operator-password-123' });
    expect(lockedAttempt.status).toBe(401);
    expect(lockedAttempt.body.code).toBe('INVALID_CREDENTIALS');

    const primaryAdmin = (await usersService.findWithAuthByEmail(ADMIN_EMAIL))!;
    await expect(
      usersService.update(primaryAdmin.id, lockUser.user.id, { role: 'operator' }),
    ).rejects.toThrow(/last active administrator/i);
  });
});
