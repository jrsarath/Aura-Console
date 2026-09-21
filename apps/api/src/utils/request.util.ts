import { Request } from 'express';

/**
 * Request-derived values used for audit records and rate-limit keys.
 *
 * `req.ip` honours Express's `trust proxy` setting. That setting is intentionally explicit rather
 * than blindly trusting `X-Forwarded-For`, which any client can forge: see `TRUST_PROXY` in
 * `.env.*.local` and the warning emitted by `assertRuntimeConfig`.
 */

const MAX_IP_LENGTH = 128;
const MAX_UA_LENGTH = 512;

const truncate = (value: string, max: number): string => (value.length > max ? value.slice(0, max) : value);

export const getClientIp = (req: Request): string => {
  const candidate = req.ip || req.socket?.remoteAddress || '';
  if (!candidate) return 'unknown';
  return truncate(candidate, MAX_IP_LENGTH);
};

export const getUserAgent = (req: Request): string | null => {
  const header = req.headers['user-agent'];
  if (typeof header !== 'string' || header.length === 0) return null;
  return truncate(header, MAX_UA_LENGTH);
};

export const getRequestId = (req: Request): string | null => {
  const existing = req.requestId;
  if (typeof existing === 'string' && existing.length > 0) return truncate(existing, 64);

  const header = req.headers['x-request-id'];
  if (typeof header === 'string' && header.length > 0) return truncate(header, 64);

  return null;
};

// ---------------------------------------------------------------------------
// Download diagnostics
// ---------------------------------------------------------------------------

/**
 * Request headers worth keeping on a `Download` record, and nothing else.
 *
 * These describe *how* the artifact was requested — enough to debug a failed or partial OTA update,
 * prove that a caching proxy did not serve a stale `If-None-Match`, or correlate a download with the
 * device's own log via `x-request-id`. Client identity is deliberately absent: a device-facing
 * endpoint is unauthenticated, but that is no reason to persist `cookie`, `authorization`, or the
 * arbitrary headers a browser or bot may send to a public URL. Storage is an allowlist rather than a
 * denylist so a new sensitive header cannot start being recorded by default.
 */
export const DIAGNOSTIC_HEADER_ALLOWLIST = ['accept', 'accept-encoding', 'content-type', 'range', 'if-none-match', 'x-request-id'] as const;

export type DiagnosticHeaders = Record<string, string>;

const MAX_DIAGNOSTIC_HEADER_LENGTH = 200;

export const pickDiagnosticHeaders = (headers: Request['headers'] | undefined): DiagnosticHeaders => {
  const picked: DiagnosticHeaders = {};
  if (!headers) return picked;

  for (const name of DIAGNOSTIC_HEADER_ALLOWLIST) {
    const value = headers[name];
    const single = Array.isArray(value) ? value.join(', ') : value;
    if (typeof single === 'string' && single.length > 0) {
      picked[name] = truncate(single, MAX_DIAGNOSTIC_HEADER_LENGTH);
    }
  }

  return picked;
};

/**
 * Makes an arbitrary value safe to interpolate into a single-line log record.
 *
 * The text OTA log is line-oriented, so a value containing a newline could forge an extra record —
 * the classic log-injection problem. Control characters are replaced with spaces (rather than dropped,
 * so the value stays readable) and the result is capped to keep one bad request from writing a
 * megabyte-long line.
 */
export const sanitizeLogField = (value: unknown, maxLength = 256): string => {
  const text = typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
  const flattened = text.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');

  return truncate(flattened, maxLength);
};
