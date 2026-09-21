import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { SCRYPT_BLOCK_SIZE, SCRYPT_COST, SCRYPT_PARALLELIZATION } from '@config';

/**
 * Password hashing based on Node's built-in scrypt.
 *
 * Chosen over Argon2id to avoid a native (node-gyp/napi) dependency in the server image; scrypt is
 * the OWASP-accepted alternative and is memory-hard. Defaults follow the OWASP recommendation of
 * N=2^17, r=8, p=1 (~128 MiB per hash). Hashing is deliberately expensive, so callers must be
 * rate limited.
 */

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

export const SCRYPT_ID = 'scrypt';
export const DEFAULT_SCRYPT_PARAMS: ScryptParams = {
  N: SCRYPT_COST,
  r: SCRYPT_BLOCK_SIZE,
  p: SCRYPT_PARALLELIZATION,
};

const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const MIN_MEMORY = 32 * 1024 * 1024;

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

/**
 * scrypt requires `maxmem` to exceed roughly 128 * N * r bytes, otherwise Node throws. We derive it
 * from the cost parameters so that raising N stays a configuration change rather than a crash.
 */
const memoryFor = ({ N, r }: ScryptParams): number => Math.max(MIN_MEMORY, 128 * N * r * 2);

const derive = (password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> =>
  scrypt(password, salt, KEY_LENGTH, { ...params, maxmem: memoryFor(params) });

/**
 * Produces `scrypt$N$r$p$salt$hash`. The parameters travel with the hash so they can be raised
 * later without invalidating existing credentials.
 */
export const hashPassword = async (password: string, params: ScryptParams = DEFAULT_SCRYPT_PARAMS): Promise<string> => {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('password must be a non-empty string');
  }

  const salt = randomBytes(SALT_LENGTH);
  const derived = await derive(password, salt, params);

  return [SCRYPT_ID, params.N, params.r, params.p, salt.toString('base64'), derived.toString('base64')].join('$');
};

interface ParsedHash {
  params: ScryptParams;
  salt: Buffer;
  hash: Buffer;
}

const parseHash = (stored: string): ParsedHash | null => {
  if (typeof stored !== 'string') return null;

  const parts = stored.split('$');
  if (parts.length !== 6) return null;

  const [id, rawN, rawR, rawP, rawSalt, rawHash] = parts;
  if (id !== SCRYPT_ID) return null;

  const N = Number(rawN);
  const r = Number(rawR);
  const p = Number(rawP);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return null;
  if (N < 2 || r < 1 || p < 1 || N > 2 ** 24 || r > 64 || p > 16) return null;

  let salt: Buffer;
  let hash: Buffer;
  try {
    salt = Buffer.from(rawSalt, 'base64');
    hash = Buffer.from(rawHash, 'base64');
  } catch {
    return null;
  }

  if (salt.length < 8 || hash.length !== KEY_LENGTH) return null;

  return { params: { N, r, p }, salt, hash };
};

/**
 * Constant-time verification. Returns false for malformed stored hashes rather than throwing, so a
 * corrupt row cannot be distinguished from a wrong password by the caller's error handling.
 */
export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
  if (typeof password !== 'string' || password.length === 0) return false;

  const parsed = parseHash(stored);
  if (!parsed) return false;

  try {
    const derived = await derive(password, parsed.salt, parsed.params);
    if (derived.length !== parsed.hash.length) return false;
    return timingSafeEqual(derived, parsed.hash);
  } catch {
    return false;
  }
};

/** True when a stored hash was produced with weaker parameters than the current configuration. */
export const passwordNeedsRehash = (stored: string, params: ScryptParams = DEFAULT_SCRYPT_PARAMS): boolean => {
  const parsed = parseHash(stored);
  if (!parsed) return true;
  return parsed.params.N < params.N || parsed.params.r < params.r || parsed.params.p < params.p;
};

/**
 * A throwaway hash used to equalise the cost of "unknown user" and "wrong password" login paths.
 * Generated once, lazily, so process startup does not pay for it.
 */
let dummyHash: Promise<string> | null = null;

export const getDummyHash = (): Promise<string> => {
  if (!dummyHash) {
    dummyHash = hashPassword(randomBytes(32).toString('hex'));
  }
  return dummyHash;
};

/** Runs a verification against the dummy hash and always resolves, to consume comparable CPU time. */
export const verifyAgainstDummy = async (password: string): Promise<false> => {
  try {
    await verifyPassword(password, await getDummyHash());
  } catch {
    /* ignore — the result is intentionally discarded */
  }
  return false;
};

/**
 * Small denylist of passwords that pass a length check but are trivially guessable for an internal
 * tool. NIST 800-63B favours length plus a breach denylist over composition rules, so there are no
 * character-class requirements here.
 */
const COMMON_PASSWORDS = new Set([
  'passwordpassword',
  'administrator',
  'administrator1',
  'letmeinletmein',
  'qwertyuiop123',
  'password1234',
  'password12345',
  'welcome12345',
  'changemechangeme',
  '123456789012',
  '1234567890123',
  'iloveyouiloveyou',
  'auraotaadmin',
]);

/**
 * Returns a human-readable problem with the password, or null when acceptable.
 * `forbiddenSubstrings` should include values such as the user's email local part.
 */
export const validatePasswordStrength = (password: string, forbiddenSubstrings: string[] = []): string | null => {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Password must be at most ${MAX_PASSWORD_LENGTH} characters`;

  const normalised = password.toLowerCase();

  if (COMMON_PASSWORDS.has(normalised)) return 'Password is too common';
  if (/^(.)\1+$/.test(password)) return 'Password must not be a single repeated character';

  for (const forbidden of forbiddenSubstrings) {
    const needle = String(forbidden || '')
      .trim()
      .toLowerCase();
    if (needle.length >= 3 && normalised.includes(needle)) {
      return 'Password must not contain your email address or name';
    }
  }

  return null;
};
