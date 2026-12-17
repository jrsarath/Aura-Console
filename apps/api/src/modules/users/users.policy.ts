import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';

const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_MAXMEM = 256 * 1024 * 1024; // 256 MiB (Spec §3.1)

const UNAMBIGUOUS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MAX_MINUTES = 15;

const COMMON_PASSWORDS = new Set([
  'auraotaadmin',
  'auraconsoleadmin',
  'auraconsole123',
  'password1234',
  'password12345',
  '123456789012',
  'qwertyuiop12',
  'administrator',
  'admin1234567',
  'letmein12345',
  'welcome12345',
  'changeme1234',
  'supersecret1',
  'iloveyou1234',
  'monkey123456',
  'dragon123456',
  'football1234',
  'baseball1234',
  'trustno12345',
  'sunshine1234',
]);

function scryptAsync(password: string, salt: Buffer, cost: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, SCRYPT_KEYLEN, { N: cost, r, p, maxmem: SCRYPT_MAXMEM }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export function computeLockoutDurationMs(consecutiveFailures: number): number {
  if (consecutiveFailures < LOCKOUT_THRESHOLD) {
    return 0;
  }
  const exponent = consecutiveFailures - LOCKOUT_THRESHOLD;
  const minutes = Math.min(LOCKOUT_MAX_MINUTES, Math.pow(2, exponent));
  return minutes * 60_000;
}

export interface PasswordPolicyContext {
  email?: string;
  name?: string;
}

@Injectable()
export class UsersPolicy {
  private dummyHashPromise: Promise<string> | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(SCRYPT_SALT_BYTES);
    const derived = await scryptAsync(password, salt, this.config.scryptCost, SCRYPT_R, SCRYPT_P);
    return `scrypt$${this.config.scryptCost}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const cost = Number.parseInt(parts[1]!, 10);
    const r = Number.parseInt(parts[2]!, 10);
    const p = Number.parseInt(parts[3]!, 10);
    if (!Number.isFinite(cost) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
    const salt = Buffer.from(parts[4]!, 'base64');
    const expected = Buffer.from(parts[5]!, 'base64');
    if (salt.length === 0 || expected.length !== SCRYPT_KEYLEN) return false;
    const derived = await scryptAsync(password, salt, cost, r, p);
    return timingSafeEqual(derived, expected);
  }

  async verifyDummyPassword(password: string): Promise<void> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hashPassword('dummy-timing-equalization-password');
    }
    const dummyHash = await this.dummyHashPromise;
    await this.verifyPassword(password, dummyHash);
  }

  needsPasswordRehash(storedHash: string): boolean {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return true;
    return Number.parseInt(parts[1]!, 10) !== this.config.scryptCost;
  }

  validatePasswordPolicy(password: string, context: PasswordPolicyContext = {}): string[] {
    const violations: string[] = [];

    if (password.length < 12) {
      violations.push('Password must be at least 12 characters long');
    }
    if (password.length > 128) {
      violations.push('Password must be at most 128 characters long');
    }
    if (password.length > 0 && new Set(password).size === 1) {
      violations.push('Password cannot consist of a single repeated character');
    }

    const lower = password.toLowerCase();
    if (COMMON_PASSWORDS.has(lower)) {
      violations.push('Password is too common and is on the denylist');
    }

    if (context.email) {
      const localPart = context.email.split('@')[0]?.trim().toLowerCase();
      if (localPart && localPart.length >= 3 && lower.includes(localPart)) {
        violations.push('Password must not contain your email address');
      }
    }

    if (context.name) {
      const tokens = context.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 3);
      if (tokens.some((token) => lower.includes(token))) {
        violations.push('Password must not contain your name');
      }
    }

    return violations;
  }

  assertPasswordPolicy(password: string, context: PasswordPolicyContext = {}): void {
    const violations = this.validatePasswordPolicy(password, context);
    if (violations.length > 0) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PASSWORD_POLICY_VIOLATION', violations.join('; '), {
        details: { violations },
      });
    }
  }

  generatePassword(length = 32): string {
    const chars: string[] = [];
    const maxByte = 256 - (256 % UNAMBIGUOUS_ALPHABET.length);
    while (chars.length < length) {
      const bytes = randomBytes(length);
      for (const byte of bytes) {
        if (byte < maxByte) {
          chars.push(UNAMBIGUOUS_ALPHABET[byte % UNAMBIGUOUS_ALPHABET.length]!);
          if (chars.length === length) break;
        }
      }
    }
    return chars.join('');
  }
}
