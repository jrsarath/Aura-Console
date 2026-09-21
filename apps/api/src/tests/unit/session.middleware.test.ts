import { NextFunction, Request, Response } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import AuthService from '@modules/auth/auth.service';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  CsrfMiddleware,
  SESSION_COOKIE_NAME,
  clearSessionCookies,
  csrfCookieOptions,
  sessionCookieOptions,
  setSessionCookies,
  SessionMiddleware,
} from '@modules/auth/session.middleware';
import { hashToken } from '@utils/token.util';

/**
 * Session and CSRF enforcement, tested at the unit level.
 *
 * The integration suite proves the chain works end to end; these tests pin the decisions inside it,
 * including the ones an integration test cannot easily reach (cookie attributes, the origin allowlist,
 * and the "do not call the database for a request that can never succeed" shortcut).
 *
 * The middleware is constructed directly rather than through Nest's injection container, which keeps
 * this a pure unit test with no database.
 */

interface FakeResponse extends Response {
  cookies: Array<{ name: string; value: string; options: Record<string, unknown> }>;
  cleared: Array<{ name: string; options: Record<string, unknown> }>;
  headers: Record<string, string>;
}

const makeResponse = (): FakeResponse => {
  const res = { cookies: [], cleared: [], headers: {} } as unknown as FakeResponse;

  res.cookie = ((name: string, value: string, options: Record<string, unknown>) => {
    res.cookies.push({ name, value, options });
    return res;
  }) as unknown as FakeResponse['cookie'];

  res.clearCookie = ((name: string, options: Record<string, unknown>) => {
    res.cleared.push({ name, options });
    return res;
  }) as unknown as FakeResponse['clearCookie'];

  res.setHeader = ((name: string, value: string) => {
    res.headers[name.toLowerCase()] = value;
    return res;
  }) as unknown as FakeResponse['setHeader'];

  return res;
};

const makeRequest = (overrides: Partial<Request> = {}): Request =>
  ({ method: 'GET', path: '/api/admin/devices', headers: {}, cookies: {}, ...overrides } as unknown as Request);

/** Captures whatever the middleware passed to `next`, or resolves to null when it continued. */
const captureNext = () => {
  const calls: unknown[] = [];
  const next = ((error?: unknown) => calls.push(error)) as unknown as NextFunction;
  return { next, calls, first: () => calls[0] as HttpException | undefined };
};

const sessionStub = (resolved: unknown) => ({
  resolveSession: jest.fn().mockResolvedValue(resolved),
});

const CSRF_TOKEN = 'csrf-token';

const RESOLVED_SESSION = {
  user: { id: 'user-1', email: 'ops@aura.test', name: 'Ops', role: 'admin' as const },
  capabilities: ['users:manage'] as const,
  sessionId: 'session-1',
  // The digest of the token the client presents. Computed rather than stubbed, so the test exercises
  // the real comparison rather than a value that happens to match itself.
  csrfTokenHash: hashToken(CSRF_TOKEN),
  expiresAt: new Date('2026-01-01T00:00:00.000Z'),
  absoluteExpiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('SessionMiddleware', () => {
  it('attaches the resolved identity, session and capabilities to the request', async () => {
    const authService = sessionStub(RESOLVED_SESSION) as unknown as AuthService;
    const middleware = new SessionMiddleware(authService);
    const req = makeRequest({ cookies: { [SESSION_COOKIE_NAME]: 'a-real-token' } });
    const { next, calls, first } = captureNext();

    await middleware.use(req, makeResponse(), next);

    expect(calls).toEqual([undefined]);
    expect(first()).toBeUndefined();
    expect((req as Request & { auth?: unknown }).auth).toEqual({
      user: RESOLVED_SESSION.user,
      session: {
        id: 'session-1',
        userId: 'user-1',
        csrfTokenHash: RESOLVED_SESSION.csrfTokenHash,
        expiresAt: RESOLVED_SESSION.expiresAt,
        absoluteExpiresAt: RESOLVED_SESSION.absoluteExpiresAt,
      },
      capabilities: RESOLVED_SESSION.capabilities,
    });
  });

  it('rejects a request with no session cookie and clears the stale cookies', async () => {
    const middleware = new SessionMiddleware(sessionStub(RESOLVED_SESSION) as unknown as AuthService);
    const res = makeResponse();
    const { next, first } = captureNext();

    await middleware.use(makeRequest(), res, next);

    expect(first()).toBeInstanceOf(HttpException);
    expect((first() as HttpException).status).toBe(401);
    expect((first() as HttpException).message).toBe('Authentication required');
    // The browser must stop presenting cookies that can never resolve again.
    expect(res.cleared.map(entry => entry.name)).toEqual([SESSION_COOKIE_NAME, CSRF_COOKIE_NAME]);
  });

  it('does not query the database for an empty or missing token', async () => {
    const authService = sessionStub(RESOLVED_SESSION);
    const middleware = new SessionMiddleware(authService as unknown as AuthService);

    await middleware.use(makeRequest({ cookies: { [SESSION_COOKIE_NAME]: '' } }), makeResponse(), captureNext().next);
    await middleware.use(makeRequest(), makeResponse(), captureNext().next);

    expect(authService.resolveSession).not.toHaveBeenCalled();
  });

  it('rejects a token the service cannot resolve, and does not attach an identity', async () => {
    const middleware = new SessionMiddleware(sessionStub(null) as unknown as AuthService);
    const req = makeRequest({ cookies: { [SESSION_COOKIE_NAME]: 'forged' } });
    const { next, first } = captureNext();

    await middleware.use(req, makeResponse(), next);

    expect((first() as HttpException).status).toBe(401);
    expect((req as Request & { auth?: unknown }).auth).toBeUndefined();
  });

  it('forwards a failure from the service rather than answering 401 itself', async () => {
    // A database outage is a 500, not an authentication failure: reporting it as 401 would tell an
    // operator their credentials are wrong when the server is simply broken.
    const failure = new Error('database unavailable');
    const middleware = new SessionMiddleware({ resolveSession: jest.fn().mockRejectedValue(failure) } as unknown as AuthService);
    const { next, first } = captureNext();

    await middleware.use(makeRequest({ cookies: { [SESSION_COOKIE_NAME]: 'token' } }), makeResponse(), next);

    expect(first()).toBe(failure);
  });
});

describe('CsrfMiddleware', () => {
  const withSession = (overrides: Partial<Request> = {}): Request =>
    makeRequest({
      ...overrides,
      auth: {
        user: RESOLVED_SESSION.user,
        session: {
          id: 'session-1',
          userId: 'user-1',
          csrfTokenHash: RESOLVED_SESSION.csrfTokenHash,
          expiresAt: new Date(),
          absoluteExpiresAt: new Date(),
        },
        capabilities: [],
      },
    } as unknown as Partial<Request>);

  it.each(['GET', 'HEAD', 'OPTIONS'])('does not require a token for %s', async method => {
    const middleware = new CsrfMiddleware();
    const { next, calls } = captureNext();

    middleware.use(withSession({ method }), makeResponse(), next);

    expect(calls).toEqual([undefined]);
  });

  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('requires a token for %s', method => {
    const middleware = new CsrfMiddleware();
    const { next, first } = captureNext();

    middleware.use(withSession({ method }), makeResponse(), next);

    expect((first() as HttpException).status).toBe(403);
    expect((first() as HttpException).message).toBe('Missing CSRF token');
  });

  it('accepts the token that matches the session-bound digest', () => {
    const middleware = new CsrfMiddleware();
    const { next, calls } = captureNext();

    middleware.use(withSession({ method: 'POST', headers: { [CSRF_HEADER_NAME]: CSRF_TOKEN } }), makeResponse(), next);

    expect(calls).toEqual([undefined]);
  });

  it('rejects a token that does not match the session digest', () => {
    const middleware = new CsrfMiddleware();
    const { next, first } = captureNext();

    middleware.use(withSession({ method: 'POST', headers: { [CSRF_HEADER_NAME]: 'a-different-token' } }), makeResponse(), next);

    expect((first() as HttpException).status).toBe(403);
    expect((first() as HttpException).message).toBe('Invalid CSRF token');
  });

  it('rejects a mutation that never passed authentication', () => {
    const middleware = new CsrfMiddleware();
    const { next, first } = captureNext();

    middleware.use(makeRequest({ method: 'POST' }), makeResponse(), next);

    expect((first() as HttpException).status).toBe(401);
  });

  it('reduces a duplicated header to a single value before comparing it', () => {
    const middleware = new CsrfMiddleware();

    // Express represents a header sent more than once as an array. Only one value can be meaningfully
    // compared against the session digest, so the first is used — deterministically, and only that one.
    const accepted = captureNext();
    middleware.use(withSession({ method: 'POST', headers: { [CSRF_HEADER_NAME]: [CSRF_TOKEN, CSRF_TOKEN] } }), makeResponse(), accepted.next);
    expect(accepted.calls).toEqual([undefined]);

    // A duplicated header whose first value is wrong is still rejected — the array cannot be used to
    // smuggle a second chance at the comparison.
    const rejected = captureNext();
    middleware.use(withSession({ method: 'POST', headers: { [CSRF_HEADER_NAME]: ['wrong', CSRF_TOKEN] } }), makeResponse(), rejected.next);
    expect((rejected.first() as HttpException).message).toBe('Invalid CSRF token');
  });

  describe('origin checks', () => {
    const post = (origin?: string | undefined) =>
      withSession({ method: 'POST', headers: { [CSRF_HEADER_NAME]: CSRF_TOKEN, ...(origin === undefined ? {} : { origin }) } });

    /** Same request, with the `Host` header a browser would send for a same-origin call. */
    const withHost = (origin: string | undefined, host: string | undefined): Request => {
      const request = post(origin);
      return { ...request, headers: { ...request.headers, ...(host ? { host } : {}) } } as unknown as Request;
    };

    it('allows a request with no Origin header, because the double-submit token is still required', () => {
      const middleware = new CsrfMiddleware();
      const { next, calls } = captureNext();

      middleware.use(withHost(undefined, 'ota.example.com'), makeResponse(), next);

      expect(calls).toEqual([undefined]);
    });

    it('allows the same origin as the request host', () => {
      const middleware = new CsrfMiddleware();
      const { next, calls } = captureNext();

      middleware.use(withHost('https://ota.example.com', 'ota.example.com'), makeResponse(), next);

      expect(calls).toEqual([undefined]);
    });

    it('rejects a foreign origin even when the token is correct', () => {
      const middleware = new CsrfMiddleware();
      const { next, first } = captureNext();

      middleware.use(withHost('https://evil.example.com', 'ota.example.com'), makeResponse(), next);

      expect((first() as HttpException).status).toBe(403);
      expect((first() as HttpException).message).toBe('Request origin is not allowed');
    });

    it('rejects a foreign origin that only shares a suffix with the host', () => {
      // The check compares entire hosts, so `ota.example.com.attacker.test` must not pass merely by
      // ending with the real host name.
      const middleware = new CsrfMiddleware();
      const { next, first } = captureNext();

      middleware.use(withHost('https://ota.example.com.attacker.test', 'ota.example.com'), makeResponse(), next);

      expect((first() as HttpException).message).toBe('Request origin is not allowed');
    });

    it('rejects a non-http(s) scheme', () => {
      const middleware = new CsrfMiddleware();
      const { next, first } = captureNext();

      middleware.use(withHost('file:///etc/passwd', 'ota.example.com'), makeResponse(), next);

      expect((first() as HttpException).message).toBe('Request origin is not allowed');
    });

    it('rejects an unparseable origin rather than ignoring it', () => {
      const middleware = new CsrfMiddleware();
      const { next, first } = captureNext();

      middleware.use(withHost('not a url', 'ota.example.com'), makeResponse(), next);

      expect((first() as HttpException).message).toBe('Request origin is not allowed');
    });
  });
});

describe('session cookies', () => {
  it('sends a HttpOnly session cookie and a script-readable CSRF cookie', () => {
    const res = makeResponse();
    const expiresAt = new Date('2026-01-01T00:00:00.000Z');

    setSessionCookies(res, { token: 'session-token', csrfToken: 'csrf-token', expiresAt });

    const session = res.cookies.find(cookie => cookie.name === SESSION_COOKIE_NAME);
    const csrf = res.cookies.find(cookie => cookie.name === CSRF_COOKIE_NAME);

    // XSS must not be able to read the session token...
    expect(session?.options.httpOnly).toBe(true);
    // ...but the SPA has to read the CSRF token in order to echo it back.
    expect(csrf?.options.httpOnly).toBe(false);

    // Both are SameSite=Strict, which is the first line of defence against cross-site requests.
    expect(session?.options.sameSite).toBe('strict');
    expect(csrf?.options.sameSite).toBe('strict');
    expect(session?.options.path).toBe('/');
    expect(session?.options.expires).toEqual(expiresAt);
  });

  it('keeps the cookie settings identical between setting and clearing', () => {
    // A mismatch here (a different path or domain) leaves the cookie in place after logout, so the
    // browser keeps presenting a session the server has already revoked.
    const res = makeResponse();

    setSessionCookies(res, { token: 'session-token', csrfToken: 'csrf-token', expiresAt: new Date() });
    clearSessionCookies(res);

    const set = res.cookies.find(cookie => cookie.name === SESSION_COOKIE_NAME)?.options;
    const cleared = res.cleared.find(cookie => cookie.name === SESSION_COOKIE_NAME)?.options;

    expect(cleared?.path).toBe(set?.path);
    expect(cleared?.sameSite).toBe(set?.sameSite);
    expect(cleared?.secure).toBe(set?.secure);
  });

  it('keeps Secure off outside production and carries no expiry when none is given', () => {
    const options = sessionCookieOptions();

    expect(options.secure).toBe(false);
    expect(options.expires).toBeUndefined();
    expect(csrfCookieOptions().httpOnly).toBe(false);
  });
});
