import { z } from 'zod';

function parseBooleanFlag(value: unknown, fallback: boolean): boolean | unknown {
  if (value === undefined || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return value;
}

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

const rawEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).optional(),

    // Database (PostgreSQL)
    DATABASE_URL: z.string().trim().min(1).optional(),
    DB_HOST: z.string().trim().min(1).default('localhost'),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    DB_DATABASE: z.string().trim().min(1).optional(),
    DB_USER: z.string().trim().min(1).default('aura'),
    DB_PASSWORD: z.string().default('aura'),
    DB_SSL: z.preprocess((v) => parseBooleanFlag(v, false), z.boolean()),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),

    // Web & Security
    ORIGIN: z.string().trim().default('http://localhost:5173'),
    CREDENTIALS: z.preprocess((v) => parseBooleanFlag(v, true), z.boolean()),
    ADMIN_ALLOWED_ORIGINS: z.string().trim().default(''),
    TRUST_PROXY: z.string().trim().default('false'),
    WEBUI_DIST_DIR: z.string().trim().default('../web/dist'),
    COOKIE_SECURE: z.preprocess(
      (v) => (v === undefined || v === '' ? undefined : parseBooleanFlag(v, false)),
      z.boolean().optional(),
    ),
    COOKIE_DOMAIN: z.string().trim().optional(),
    SESSION_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(480),
    SESSION_ABSOLUTE_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    SCRYPT_COST: z.coerce
      .number()
      .int()
      .min(16384)
      .max(1048576)
      .refine(isPowerOfTwo, 'SCRYPT_COST must be a power of two')
      .default(131072),

    // Firmware & Signing
    FIRMWARE_DIR: z.string().trim().min(1).default('firmwares'),
    SIGNING_KEY_PATH: z.string().trim().min(1).default('keys/firmware-signing.pem'),
    SIGNING_KEY_PASSPHRASE: z.string().optional(),

    // Rate Limits (0 disables)
    RATE_LIMIT_ADMIN_PER_MINUTE: z.coerce.number().int().min(0).default(300),
    RATE_LIMIT_DEVICE_PER_MINUTE: z.coerce.number().int().min(0).default(600),
    RATE_LIMIT_AGENT_PER_MINUTE: z.coerce.number().int().min(0).default(600),

    // Agent Credential Policy
    AGENT_CREDENTIAL_TTL_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
    AGENT_CREDENTIAL_MAX_TTL_DAYS: z.coerce.number().int().min(1).max(3650).default(365),
    AGENT_CREDENTIAL_ALLOW_NO_EXPIRY: z.preprocess((v) => parseBooleanFlag(v, false), z.boolean()),

    // Logging & Retention
    LOG_FORMAT: z.string().trim().min(1).default('dev'),
    LOG_DIR: z.string().trim().min(1).default('logs'),
    LOG_MAX_FILES: z.coerce.number().int().min(1).max(3650).default(30),
    OTA_LOG_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),
    DOWNLOAD_RECORD_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),
    AUDIT_LOG_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),
    WORKERS_ENABLED: z.preprocess(
      (v) => (v === undefined || v === '' ? undefined : parseBooleanFlag(v, true)),
      z.boolean().optional(),
    ),
    METRICS_PORT: z.coerce.number().int().min(0).max(65535).default(0),
  })
  .superRefine((env, ctx) => {
    if (env.AGENT_CREDENTIAL_TTL_DAYS > env.AGENT_CREDENTIAL_MAX_TTL_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AGENT_CREDENTIAL_TTL_DAYS'],
        message: 'AGENT_CREDENTIAL_TTL_DAYS must not exceed AGENT_CREDENTIAL_MAX_TTL_DAYS',
      });
    }

    if (env.NODE_ENV === 'production') {
      if (env.COOKIE_SECURE === false) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE cannot be false in production',
        });
      }
      if (!env.DATABASE_URL && !env.DB_DATABASE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL (or DB_DATABASE) is required in production',
        });
      }
    }
  });

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  dbSsl: boolean;
  dbPoolMax: number;
  dbStatementTimeoutMs: number;
  origin: string;
  credentials: boolean;
  adminAllowedOrigins: string[];
  trustProxy: boolean | number | string;
  webuiDistDir: string;
  cookieSecure: boolean;
  cookieDomain?: string;
  sessionTtlMinutes: number;
  sessionAbsoluteTtlHours: number;
  scryptCost: number;
  firmwareDir: string;
  signingKeyPath: string;
  signingKeyPassphrase?: string;
  rateLimits: {
    adminPerMinute: number;
    devicePerMinute: number;
    agentPerMinute: number;
  };
  agentCredentialPolicy: {
    ttlDays: number;
    maxTtlDays: number;
    allowNoExpiry: boolean;
  };
  logging: {
    format: string;
    dir: string;
    maxFiles: number;
    otaLogRetentionDays: number;
    downloadRecordRetentionDays: number;
    auditLogRetentionDays: number;
  };
  workersEnabled: boolean;
  metricsPort: number;
}

function parseTrustProxy(raw: string): boolean | number | string {
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'false' || normalized === '0') return false;
  if (normalized === 'true') return true;
  if (/^\d+$/.test(normalized)) return Number.parseInt(normalized, 10);
  return raw.trim();
}

export function loadAppConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = rawEnvSchema.parse(source);
  const defaultPort = parsed.NODE_ENV === 'production' ? 3000 : 3010;
  const defaultDbName =
    parsed.NODE_ENV === 'production'
      ? 'aura_console'
      : parsed.NODE_ENV === 'test'
        ? 'aura_console_test'
        : 'aura_console_dev';

  const databaseUrl =
    parsed.DATABASE_URL ??
    `postgresql://${encodeURIComponent(parsed.DB_USER)}:${encodeURIComponent(parsed.DB_PASSWORD)}@${parsed.DB_HOST}:${parsed.DB_PORT}/${parsed.DB_DATABASE ?? defaultDbName}`;

  const adminAllowedOrigins = parsed.ADMIN_ALLOWED_ORIGINS.split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT ?? defaultPort,
    databaseUrl,
    dbSsl: parsed.DB_SSL,
    dbPoolMax: parsed.DB_POOL_MAX,
    dbStatementTimeoutMs: parsed.DB_STATEMENT_TIMEOUT_MS,
    origin: parsed.ORIGIN,
    credentials: parsed.CREDENTIALS,
    adminAllowedOrigins,
    trustProxy: parseTrustProxy(parsed.TRUST_PROXY),
    webuiDistDir: parsed.WEBUI_DIST_DIR,
    cookieSecure: parsed.COOKIE_SECURE ?? parsed.NODE_ENV === 'production',
    cookieDomain: parsed.COOKIE_DOMAIN || undefined,
    sessionTtlMinutes: parsed.SESSION_TTL_MINUTES,
    sessionAbsoluteTtlHours: parsed.SESSION_ABSOLUTE_TTL_HOURS,
    scryptCost: parsed.SCRYPT_COST,
    firmwareDir: parsed.FIRMWARE_DIR,
    signingKeyPath: parsed.SIGNING_KEY_PATH,
    signingKeyPassphrase: parsed.SIGNING_KEY_PASSPHRASE || undefined,
    rateLimits: {
      adminPerMinute: parsed.RATE_LIMIT_ADMIN_PER_MINUTE,
      devicePerMinute: parsed.RATE_LIMIT_DEVICE_PER_MINUTE,
      agentPerMinute: parsed.RATE_LIMIT_AGENT_PER_MINUTE,
    },
    agentCredentialPolicy: {
      ttlDays: parsed.AGENT_CREDENTIAL_TTL_DAYS,
      maxTtlDays: parsed.AGENT_CREDENTIAL_MAX_TTL_DAYS,
      allowNoExpiry: parsed.AGENT_CREDENTIAL_ALLOW_NO_EXPIRY,
    },
    logging: {
      format: parsed.LOG_FORMAT,
      dir: parsed.LOG_DIR,
      maxFiles: parsed.LOG_MAX_FILES,
      otaLogRetentionDays: parsed.OTA_LOG_RETENTION_DAYS,
      downloadRecordRetentionDays: parsed.DOWNLOAD_RECORD_RETENTION_DAYS,
      auditLogRetentionDays: parsed.AUDIT_LOG_RETENTION_DAYS,
    },
    workersEnabled: parsed.WORKERS_ENABLED ?? parsed.NODE_ENV !== 'test',
    metricsPort: parsed.METRICS_PORT,
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
