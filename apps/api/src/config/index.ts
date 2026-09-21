import { config } from 'dotenv';
config({ path: `.env.${process.env.NODE_ENV || 'development'}.local` });

export const CREDENTIALS = process.env.CREDENTIALS === 'true';
export const { NODE_ENV, PORT, DB_HOST, DB_PORT, DB_DATABASE, SECRET_KEY, LOG_FORMAT, LOG_DIR, ORIGIN } = process.env;

// Directory (relative to project root) where firmware files are stored. Can be overridden by FIRMWARE_DIR env var.
export const FIRMWARE_DIR = process.env.FIRMWARE_DIR || 'firmwares';

// ---------------------------------------------------------------------------
// Admin web UI settings
// ---------------------------------------------------------------------------

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/** Built SPA assets, served at /admin. Relative to the project root, like FIRMWARE_DIR. */
export const WEBUI_DIST_DIR = process.env.WEBUI_DIST_DIR || '../web/dist';

/** Sliding (idle) session lifetime in minutes. */
export const SESSION_TTL_MINUTES = num(process.env.SESSION_TTL_MINUTES, 480);

/** Hard cap on session lifetime in hours; sliding refresh may never exceed it. */
export const SESSION_ABSOLUTE_TTL_HOURS = num(process.env.SESSION_ABSOLUTE_TTL_HOURS, 24);

/** `Secure` cookie flag. Defaults to on in production so TLS deployments are safe by default. */
export const COOKIE_SECURE = process.env.COOKIE_SECURE !== undefined ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production';

export const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN;

/** PKCS#8 PEM holding the firmware signing key. Relative paths resolve against the project root. */
export const SIGNING_KEY_PATH = process.env.SIGNING_KEY_PATH || 'keys/firmware-signing.pem';

/** Passphrase for an encrypted signing key. Unset means the key must be unencrypted. */
export const SIGNING_KEY_PASSPHRASE = process.env.SIGNING_KEY_PASSPHRASE || undefined;

/**
 * scrypt cost parameters. Defaults follow the OWASP recommendation (N=2^17, r=8, p=1).
 * Lower N on memory-constrained hosts, e.g. SCRYPT_COST=65536.
 */
export const SCRYPT_COST = num(process.env.SCRYPT_COST, 2 ** 17);
export const SCRYPT_BLOCK_SIZE = num(process.env.SCRYPT_BLOCK_SIZE, 8);
export const SCRYPT_PARALLELIZATION = num(process.env.SCRYPT_PARALLELIZATION, 1);

/** Comma-separated list of allowed origins for admin mutations. Empty means same-origin only. */
export const ADMIN_ALLOWED_ORIGINS = (process.env.ADMIN_ALLOWED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

/**
 * Express `trust proxy` value.
 *
 * Left off by default because trusting a client-supplied `X-Forwarded-For` would let anyone spoof the
 * source address used for rate limiting and audit records. Deployments behind nginx should set this
 * to the number of proxy hops (or a subnet such as `loopback`).
 */
const parseTrustProxy = (value: string | undefined): boolean | number | string => {
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;

  const asNumber = Number(value);
  if (Number.isFinite(asNumber) && asNumber >= 0) return asNumber;

  return value;
};

export const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY);
