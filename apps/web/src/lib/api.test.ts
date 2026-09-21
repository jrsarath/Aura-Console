import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, hasCapability } from '@/lib/api';
import { errorResponse, jsonResponse, stubFetch } from '@/test/test-utils';

/**
 * The request layer is the only place the browser handles session and CSRF material, so these tests
 * are about behaviour a regression could silently weaken: that cookies are sent, that the CSRF token
 * accompanies every mutating verb, and that failures become typed errors rather than data.
 */

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/`;
};

const clearCookies = () => {
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0]?.trim();
    if (name) document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
};

const headersOf = (init: RequestInit | undefined): Record<string, string> => (init?.headers as Record<string, string>) ?? {};

describe('api request layer', () => {
  beforeEach(() => {
    clearCookies();
  });

  afterEach(() => {
    clearCookies();
  });

  describe('CSRF handling', () => {
    it('sends the CSRF token from its cookie on a mutating request', async () => {
      setCookie('aura_csrf', 'csrf-token-value');
      const { calls } = stubFetch([{ method: 'POST', path: '/api/admin/auth/logout', respond: () => new Response(null, { status: 204 }) }]);

      await api.auth.logout();

      expect(headersOf(calls[0].init)['X-CSRF-Token']).toBe('csrf-token-value');
    });

    it('does not send a CSRF header on safe reads', async () => {
      setCookie('aura_csrf', 'csrf-token-value');
      const { calls } = stubFetch([{ path: '/api/admin/devices', respond: () => jsonResponse({ items: [] }) }]);

      await api.devices.list();

      expect(headersOf(calls[0].init)['X-CSRF-Token']).toBeUndefined();
    });

    it('omits the header when no token cookie is present rather than sending an empty one', async () => {
      const { calls } = stubFetch([{ method: 'POST', path: '/api/admin/auth/logout', respond: () => new Response(null, { status: 204 }) }]);

      await api.auth.logout();

      expect(headersOf(calls[0].init)).not.toHaveProperty('X-CSRF-Token');
    });

    it('always sends the session cookie, including on reads', async () => {
      const { calls } = stubFetch([
        { path: '/api/admin/devices', respond: () => jsonResponse({ items: [] }) },
        { method: 'POST', path: '/api/admin/auth/logout', respond: () => new Response(null, { status: 204 }) },
      ]);

      await api.devices.list();
      await api.auth.logout();

      expect(calls[0].init?.credentials).toBe('same-origin');
      expect(calls[1].init?.credentials).toBe('same-origin');
    });
  });

  describe('request shaping', () => {
    it('serialises a JSON body and declares its content type', async () => {
      setCookie('aura_csrf', 'token');
      const { calls } = stubFetch([{ method: 'POST', path: '/api/admin/auth/login', respond: () => jsonResponse({ user: {}, capabilities: [] }) }]);

      await api.auth.login('someone@aura.test', 'a-password-value');

      expect(headersOf(calls[0].init)['Content-Type']).toBe('application/json');
      expect(JSON.parse(String(calls[0].init?.body))).toEqual({ email: 'someone@aura.test', password: 'a-password-value' });
    });

    it('drops empty query parameters instead of sending blanks', async () => {
      const { calls } = stubFetch([{ path: '/api/admin/firmwares', respond: () => jsonResponse({ items: [], page: 1, pageSize: 25, total: 0, totalPages: 0 }) }]);

      await api.firmwares.list({ page: 1, device: '', search: undefined, hardwareRevision: '2' });

      expect(calls[0].url).toContain('page=1');
      expect(calls[0].url).toContain('hardwareRevision=2');
      expect(calls[0].url).not.toContain('device=');
      expect(calls[0].url).not.toContain('search=');
    });

    it('url-encodes identifiers placed in the path', async () => {
      const { calls } = stubFetch([{ method: 'PATCH', path: '/api/admin/users/', respond: () => jsonResponse({}) }]);
      setCookie('aura_csrf', 'token');

      await api.users.update('id/with/slashes', { role: 'viewer' });

      expect(calls[0].url).toContain('id%2Fwith%2Fslashes');
    });
  });

  describe('error handling', () => {
    it('returns undefined for a 204 rather than trying to parse a body', async () => {
      setCookie('aura_csrf', 'token');
      stubFetch([{ method: 'POST', path: '/api/admin/auth/logout', respond: () => new Response(null, { status: 204 }) }]);

      await expect(api.auth.logout()).resolves.toBeUndefined();
    });

    it('surfaces the server message and request id on failure', async () => {
      stubFetch([{ path: '/api/admin/devices', respond: () => errorResponse(500, 'Unable to reach the database', 'req-42') }]);

      const error = await api.devices.list().catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).message).toBe('Unable to reach the database');
      expect((error as ApiError).requestId).toBe('req-42');
      expect((error as ApiError).status).toBe(500);
    });

    it('classifies 401 and 403 distinctly so the UI can react appropriately', async () => {
      stubFetch([{ path: '/api/admin/devices', respond: () => errorResponse(401, 'Authentication required') }]);
      const unauthenticated = await api.devices.list().catch((caught: unknown) => caught);
      expect((unauthenticated as ApiError).isUnauthenticated).toBe(true);
      expect((unauthenticated as ApiError).isForbidden).toBe(false);

      stubFetch([{ path: '/api/admin/devices', respond: () => errorResponse(403, 'You do not have permission to perform this action') }]);
      const forbidden = await api.devices.list().catch((caught: unknown) => caught);
      expect((forbidden as ApiError).isForbidden).toBe(true);
    });

    it('falls back to a status-derived message when the body is not JSON', async () => {
      stubFetch([{ path: '/api/admin/devices', respond: () => new Response('<html>gateway error</html>', { status: 502 }) }]);

      const error = await api.devices.list().catch((caught: unknown) => caught);

      expect((error as ApiError).message).toBe('The server encountered an error.');
    });

    it('explains an expired session in operator terms', async () => {
      stubFetch([{ path: '/api/admin/devices', respond: () => new Response('not json', { status: 401 }) }]);

      const error = await api.devices.list().catch((caught: unknown) => caught);

      expect((error as ApiError).message).toMatch(/session has expired/i);
    });

    it('propagates a network failure instead of swallowing it', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
      );

      await expect(api.devices.list()).rejects.toThrow('Failed to fetch');
    });
  });

  describe('firmware download', () => {
    it('disassembles the object URL after triggering the download', async () => {
      const blob = new Blob(['FIRMWARE'], { type: 'application/octet-stream' });
      stubFetch([{ path: '/download', respond: () => new Response(blob, { status: 200 }) }]);

      const createObjectURL = vi.fn(() => 'blob:mock-object-url');
      const revokeObjectURL = vi.fn();
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      await api.firmwares.download('fixture-id', 'firmware-1.0.0.bin');

      expect(clickSpy).toHaveBeenCalled();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-object-url');
    });

    it('raises an error instead of navigating away when the server refuses', async () => {
      stubFetch([{ path: '/download', respond: () => errorResponse(403, 'You do not have permission to perform this action') }]);

      const error = await api.firmwares.download('fixture-id', 'firmware.bin').catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).message).toMatch(/permission/i);
    });
  });
});

describe('hasCapability', () => {
  it('is false for an absent capability list, so a loading session grants nothing', () => {
    expect(hasCapability(undefined, 'users:manage')).toBe(false);
    expect(hasCapability([], 'devices:read')).toBe(false);
  });

  it('is true only for a listed capability', () => {
    expect(hasCapability(['devices:read'], 'devices:read')).toBe(true);
    expect(hasCapability(['devices:read'], 'users:manage')).toBe(false);
  });
});
