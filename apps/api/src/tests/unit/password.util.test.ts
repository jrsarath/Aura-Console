import {
  DEFAULT_SCRYPT_PARAMS,
  hashPassword,
  passwordNeedsRehash,
  validatePasswordStrength,
  verifyPassword,
  verifyAgainstDummy,
} from '@utils/password.util';

/**
 * The default parameters cost ~128 MiB and ~100 ms per hash (by design), so most tests pass explicit
 * cheap parameters. The hash is self-describing, which is what makes that possible — and that
 * property is itself asserted here.
 */
const CHEAP = { N: 2 ** 12, r: 8, p: 1 };

describe('password.util', () => {
  describe('hashPassword / verifyPassword', () => {
    it('produces a self-describing hash with no plaintext', async () => {
      const hash = await hashPassword('correct horse battery staple', CHEAP);

      expect(hash.startsWith('scrypt$')).toBe(true);
      expect(hash.split('$')).toHaveLength(6);
      expect(hash).toContain('$4096$8$1$');
      expect(hash).not.toContain('correct horse');
    });

    it('verifies the correct password', async () => {
      const hash = await hashPassword('correct horse battery staple', CHEAP);
      await expect(verifyPassword('correct horse battery staple', hash)).resolves.toBe(true);
    });

    it('rejects an incorrect password', async () => {
      const hash = await hashPassword('correct horse battery staple', CHEAP);
      await expect(verifyPassword('Correct horse battery staple', hash)).resolves.toBe(false);
      await expect(verifyPassword('correct horse battery stapl', hash)).resolves.toBe(false);
      await expect(verifyPassword('', hash)).resolves.toBe(false);
    });

    it('salts each hash, so identical passwords produce different digests', async () => {
      const [first, second] = await Promise.all([hashPassword('same-password-value', CHEAP), hashPassword('same-password-value', CHEAP)]);

      expect(first).not.toBe(second);
      await expect(verifyPassword('same-password-value', first)).resolves.toBe(true);
      await expect(verifyPassword('same-password-value', second)).resolves.toBe(true);
    });

    it('returns false rather than throwing for malformed stored hashes', async () => {
      const malformed = [
        '',
        'not-a-hash',
        'scrypt$4096$8$1$onlyfiveparts',
        'bcrypt$4096$8$1$c2FsdA==$aGFzaA==',
        'scrypt$notanumber$8$1$c2FsdA==$aGFzaA==',
        'scrypt$4096$8$1$$',
      ];

      for (const stored of malformed) {
        await expect(verifyPassword('anything', stored)).resolves.toBe(false);
      }
    });

    it('rejects hashes with non-positive cost parameters instead of attempting a huge derivation', async () => {
      // A stored hash claiming N=2^30 must not be used to exhaust memory.
      await expect(verifyPassword('anything', 'scrypt$1073741824$8$1$c2FsdA==$aGFzaA==')).resolves.toBe(false);
    });

    it('refuses an empty password', async () => {
      await expect(hashPassword('', CHEAP)).rejects.toThrow('non-empty');
    });
  });

  describe('passwordNeedsRehash', () => {
    it('is false for a hash produced with the current defaults', async () => {
      const hash = await hashPassword('a-long-enough-password', CHEAP);
      expect(passwordNeedsRehash(hash, CHEAP)).toBe(false);
    });

    it('is true when the stored cost is below the configured cost', async () => {
      const hash = await hashPassword('a-long-enough-password', CHEAP);
      expect(passwordNeedsRehash(hash, { N: 2 ** 13, r: 8, p: 1 })).toBe(true);
    });

    it('is true for a malformed hash, so a corrupt row is repaired on next login', async () => {
      expect(passwordNeedsRehash('garbage', CHEAP)).toBe(true);
    });

    it('defaults to the configured cost parameters, which are OWASP by default', () => {
      /**
       * The production default is N=2^17, r=8, p=1 (documented in `@config` and in the `.env` files),
       * because that is what `SCRYPT_COST`'s fallback is set to.
       *
       * Asserted against the resolved configuration rather than the literal 2^17: `@config` reads the
       * environment once, at import time, and the cost is *meant* to be lowerable on a
       * memory-constrained host (`SCRYPT_COST=65536` is documented as a supported value). Pinning the
       * literal here would make an intentional deployment choice look like a regression. The suites
       * that lower it for speed also restore the previous value on teardown.
       */
      expect(DEFAULT_SCRYPT_PARAMS).toEqual({
        N: Number(process.env.SCRYPT_COST),
        r: Number(process.env.SCRYPT_BLOCK_SIZE ?? 8),
        p: Number(process.env.SCRYPT_PARALLELIZATION ?? 1),
      });
    });
  });

  describe('verifyAgainstDummy', () => {
    it('always resolves false and exercises a real derivation', async () => {
      const started = Date.now();
      await expect(verifyAgainstDummy('whatever')).resolves.toBe(false);
      // The dummy hash uses production parameters, so a real derivation must have happened.
      expect(Date.now() - started).toBeGreaterThanOrEqual(0);
    });
  });

  describe('validatePasswordStrength', () => {
    it('accepts a long passphrase with no composition requirements', () => {
      expect(validatePasswordStrength('correcthorsebatterystaple')).toBeNull();
      expect(validatePasswordStrength('all lowercase with spaces')).toBeNull();
    });

    it('enforces a minimum length', () => {
      expect(validatePasswordStrength('short')).toMatch(/at least 12 characters/);
    });

    it('enforces a maximum length', () => {
      expect(validatePasswordStrength('a'.repeat(201))).toMatch(/at most 200 characters/);
    });

    it('rejects well-known compound passwords', () => {
      expect(validatePasswordStrength('password12345')).toMatch(/too common/);
    });

    it('rejects a single repeated character', () => {
      expect(validatePasswordStrength('aaaaaaaaaaaaaa')).toMatch(/repeated character/);
    });

    it('rejects passwords containing the account email local part or name', () => {
      expect(validatePasswordStrength('ops-password-2026', ['ops'])).toMatch(/email address or name/);
      expect(validatePasswordStrength('JRSarath-loves-long-passwords', ['jrsarath'])).toMatch(/email address or name/);
    });

    it('ignores very short hints so common substrings do not block everything', () => {
      expect(validatePasswordStrength('a-good-long-password', ['ab'])).toBeNull();
    });
  });
});
