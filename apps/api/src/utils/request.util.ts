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
