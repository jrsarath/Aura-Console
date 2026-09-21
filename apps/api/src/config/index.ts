import { config } from 'dotenv';
config({ path: `.env.${process.env.NODE_ENV || 'development'}.local` });

export const CREDENTIALS = process.env.CREDENTIALS === 'true';
export const { NODE_ENV, PORT, DB_HOST, DB_PORT, DB_DATABASE, ORIGIN } = process.env;

// `SECRET_KEY` used to be read here. It was never consumed — sessions are opaque random tokens, not
// signed JWTs — yet a production-looking value for it sat in a committed `.env.production.local`. Both
// are gone; see "Configuration and secrets" in README.md for how configuration reaches the process.

// Directory (relative to project root) where firmware files are stored. Can be overridden by FIRMWARE_DIR env var.
export const FIRMWARE_DIR = process.env.FIRMWARE_DIR || 'firmwares';

/**
 * Winston log directory. Relative to the compiled `utils/` folder when relative, which is what the
 * shipped `../logs` assumes, so application logs land in `apps/api/logs` beside the source.
 */
export const LOG_DIR = process.env.LOG_DIR || '../logs';

/** morgan access-log format. */
export const LOG_FORMAT = process.env.LOG_FORMAT || 'combined';

// ---------------------------------------------------------------------------
// Admin web UI settings
// ---------------------------------------------------------------------------

/** Reads a positive number from the environment, falling back when it is missing or unusable. `min` is 0 for settings where 0 disables the feature. */
const num = (value: string | undefined, fallback: number, min = 1): number => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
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

// ---------------------------------------------------------------------------
// Log rotation and retention
// ---------------------------------------------------------------------------

/** Rotated application log files kept per level; winston prunes the oldest beyond this. */
export const LOG_MAX_FILES = num(process.env.LOG_MAX_FILES, 30);

/**
 * Retention windows in days for the three log stores. `0` — the default — means "keep forever".
 *
 * Nothing deletes data on a schedule today. The values are validated and reported at start-up by
 * `@utils/retention`, so the intended policy is visible to operators and a future purge job has a single
 * place to read from. Application logs are rotating files rather than database rows, so their bound is
 * `LOG_MAX_FILES` instead.
 *
 * Do not pick a default here without a project reason: silently discarding a device's download history is
 * not a decision that belongs in a hardcoded constant.
 */
export const OTA_LOG_RETENTION_DAYS = num(process.env.OTA_LOG_RETENTION_DAYS, 0, 0);
export const DOWNLOAD_RECORD_RETENTION_DAYS = num(process.env.DOWNLOAD_RECORD_RETENTION_DAYS, 0, 0);
export const AUDIT_LOG_RETENTION_DAYS = num(process.env.AUDIT_LOG_RETENTION_DAYS, 0, 0);

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

/**
 * Admin dashboard requests allowed per minute, per client IP. Applied to all of `/api/admin`; the login
 * and signing endpoints keep their own tighter limits on top of it.
 */
export const RATE_LIMIT_ADMIN_PER_MINUTE = num(process.env.RATE_LIMIT_ADMIN_PER_MINUTE, 300, 0);

/**
 * Device-facing `/aura` requests allowed per minute, per client IP.
 *
 * Far more generous than the admin limit on purpose. A fleet usually reaches the server through a single
 * NAT address, and every ESP32 that polls for an update is a separate request, so a limit tuned for human
 * traffic would break real deployments. This is a saturation guard against a runaway or hostile client,
 * not a way to ration legitimate firmware downloads. Set to 0 to disable it.
 */
export const RATE_LIMIT_DEVICE_PER_MINUTE = num(process.env.RATE_LIMIT_DEVICE_PER_MINUTE, 600, 0);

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
