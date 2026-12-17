import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '@/config/env.schema';
import { computeLockoutDurationMs, UsersPolicy } from '@/modules/users/users.policy';

describe('UsersPolicy & Lockout (Spec §3.1)', () => {
  const policy = new UsersPolicy(loadAppConfig({ NODE_ENV: 'test', SCRYPT_COST: '16384' }));

  it('hashes and verifies passwords in self-describing scrypt format', async () => {
    const hash = await policy.hashPassword('correct-horse-battery-staple');
    expect(hash.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await policy.verifyPassword('correct-horse-battery-staple', hash)).toBe(true);
    expect(await policy.verifyPassword('wrong-password-attempt', hash)).toBe(false);
    expect(policy.needsPasswordRehash(hash)).toBe(false);
  });

  it('enforces NIST 800-63B password policy and returns all violations', () => {
    expect(policy.validatePasswordPolicy('short')).toContain('Password must be at least 12 characters long');
    expect(policy.validatePasswordPolicy('a'.repeat(16))).toContain(
      'Password cannot consist of a single repeated character',
    );
    expect(policy.validatePasswordPolicy('auraotaadmin')).toContain(
      'Password is too common and is on the denylist',
    );
    expect(
      policy.validatePasswordPolicy('hello-jrsarath-world', { email: 'jrsarath@aura.local', name: 'Sarath Kumar' }),
    ).toEqual(
      expect.arrayContaining([
        'Password must not contain your email address',
        'Password must not contain your name',
      ]),
    );
    expect(
      policy.validatePasswordPolicy('correct-horse-battery-staple', { email: 'ops@aura.local', name: 'Jane Doe' }),
    ).toEqual([]);
  });

  it('generates 32-character unambiguous passwords', () => {
    const pwd = policy.generatePassword();
    expect(pwd).toHaveLength(32);
    expect(pwd).not.toMatch(/[0O1lI]/);
  });

  it('computes exponential lockout durations capped at 15 minutes', () => {
    expect(computeLockoutDurationMs(4)).toBe(0);
    expect(computeLockoutDurationMs(5)).toBe(60_000);
    expect(computeLockoutDurationMs(6)).toBe(120_000);
    expect(computeLockoutDurationMs(7)).toBe(240_000);
    expect(computeLockoutDurationMs(8)).toBe(480_000);
    expect(computeLockoutDurationMs(9)).toBe(900_000);
    expect(computeLockoutDurationMs(20)).toBe(900_000);
  });
});
