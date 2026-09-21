import { Request } from 'express';
import { DIAGNOSTIC_HEADER_ALLOWLIST, getClientIp, getRequestId, getUserAgent, pickDiagnosticHeaders, sanitizeLogField } from '@utils/request.util';

/**
 * Request metadata handling.
 *
 * Two properties are load-bearing: a `Download` record must never contain more than the allowlisted
 * diagnostic headers (a device-facing endpoint sees whatever a browser or a bot sends it), and any
 * request-derived value that reaches a log line must be a single line (the OTA text log is
 * line-oriented, so an unsanitised value could forge records).
 */
describe('request.util', () => {
  const request = (headers: Record<string, unknown>, extra: Partial<Request> = {}): Request => ({ headers, ...extra } as unknown as Request);

  describe('pickDiagnosticHeaders', () => {
    it('keeps only the allowlisted headers', () => {
      const picked = pickDiagnosticHeaders(
        request({
          accept: '*/*',
          range: 'bytes=0-1023',
          'accept-encoding': 'gzip',
          'content-type': 'application/octet-stream',
          'if-none-match': 'W/"abc"',
          'x-request-id': 'req-1',
          cookie: 'session=secret',
          authorization: 'Bearer secret-token',
          'x-api-key': 'secret-key',
          'user-agent': 'ESP32 HTTPClient',
          referer: 'https://example.invalid/',
          host: 'firmware.example.invalid',
        }).headers,
      );

      expect(Object.keys(picked).sort()).toEqual([...DIAGNOSTIC_HEADER_ALLOWLIST].sort());
      expect(picked).not.toHaveProperty('cookie');
      expect(picked).not.toHaveProperty('authorization');
      expect(picked).not.toHaveProperty('x-api-key');
      expect(picked).not.toHaveProperty('user-agent');
      expect(picked).not.toHaveProperty('referer');
    });

    it('joins repeated headers and skips empty ones', () => {
      const picked = pickDiagnosticHeaders(request({ accept: ['application/json', '*/*'], range: '', 'x-request-id': undefined }).headers);

      expect(picked.accept).toBe('application/json, */*');
      expect(picked).not.toHaveProperty('range');
      expect(picked).not.toHaveProperty('x-request-id');
    });

    it('truncates a header value instead of storing an unbounded string', () => {
      const picked = pickDiagnosticHeaders(request({ accept: 'a'.repeat(1000) }).headers);

      expect(picked.accept).toHaveLength(200);
    });

    it('returns no headers when none were sent', () => {
      expect(pickDiagnosticHeaders({})).toEqual({});
      expect(pickDiagnosticHeaders(undefined)).toEqual({});
    });
  });

  describe('sanitizeLogField', () => {
    it('flattens newlines and control characters so a value cannot forge a log record', () => {
      const sanitized = sanitizeLogField('climate\n2026-01-01T00:00:00.000Z device=evil\r\n');

      expect(sanitized).not.toContain('\n');
      expect(sanitized).not.toContain('\r');
      expect(sanitized).toBe('climate 2026-01-01T00:00:00.000Z device=evil  ');
    });

    it('strips NUL and other non-printable characters', () => {
      expect(sanitizeLogField('a\0b\u0007c\u007fd')).toBe('a b c d');
    });

    it('truncates to the requested length', () => {
      expect(sanitizeLogField('x'.repeat(500), 64)).toHaveLength(64);
      expect(sanitizeLogField('x'.repeat(500))).toHaveLength(256);
    });

    it('renders non-string values without throwing', () => {
      expect(sanitizeLogField(undefined)).toBe('');
      expect(sanitizeLogField(null)).toBe('');
      expect(sanitizeLogField(42)).toBe('42');
      expect(sanitizeLogField({ a: 1 })).toBe('[object Object]');
    });
  });

  describe('getClientIp', () => {
    it('prefers the express-resolved ip and falls back to the socket address', () => {
      expect(getClientIp(request({}, { ip: '203.0.113.7' }))).toBe('203.0.113.7');
      expect(getClientIp({ headers: {}, socket: { remoteAddress: '10.0.0.1' } } as unknown as Request)).toBe('10.0.0.1');
    });

    it('reports an unknown client rather than an empty key', () => {
      expect(getClientIp({ headers: {}, socket: {} } as unknown as Request)).toBe('unknown');
    });

    it('truncates an absurd address', () => {
      expect(getClientIp(request({}, { ip: '9'.repeat(500) }))).toHaveLength(128);
    });
  });

  describe('getUserAgent', () => {
    it('returns the user agent, or null when absent or not a string', () => {
      expect(getUserAgent(request({ 'user-agent': 'ESP32 HTTPClient/1.0' }))).toBe('ESP32 HTTPClient/1.0');
      expect(getUserAgent(request({}))).toBeNull();
      expect(getUserAgent(request({ 'user-agent': ['a', 'b'] }))).toBeNull();
      expect(getUserAgent(request({ 'user-agent': '' }))).toBeNull();
    });
  });

  describe('getRequestId', () => {
    it('prefers the middleware-assigned id over the client header', () => {
      expect(getRequestId(request({ 'x-request-id': 'client' }, { requestId: 'server' }))).toBe('server');
    });

    it('falls back to the client header, then to null', () => {
      expect(getRequestId(request({ 'x-request-id': 'client' }))).toBe('client');
      expect(getRequestId(request({}))).toBeNull();
    });
  });
});
