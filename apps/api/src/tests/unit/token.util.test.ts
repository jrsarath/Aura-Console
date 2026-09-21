import { generateRequestId, generateToken, hashToken, matchesTokenHash, timingSafeEqualHex, TOKEN_BYTES } from '@utils/token.util';

describe('token.util', () => {
  describe('generateToken', () => {
    it('returns 256 bits of base64url by default', () => {
      const token = generateToken();
      // 32 bytes -> 43 base64url characters without padding.
      expect(token).toHaveLength(43);
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(Buffer.from(token, 'base64url')).toHaveLength(TOKEN_BYTES);
    });

    it('does not repeat across calls', () => {
      const tokens = new Set(Array.from({ length: 500 }, () => generateToken()));
      expect(tokens.size).toBe(500);
    });

    it('honours an explicit length', () => {
      expect(Buffer.from(generateToken(16), 'base64url')).toHaveLength(16);
    });
  });

  describe('hashToken', () => {
    it('is a deterministic sha256 hex digest', () => {
      const hash = hashToken('a-token-value');
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hashToken('a-token-value')).toBe(hash);
    });

    it('differs for different tokens', () => {
      expect(hashToken('one')).not.toBe(hashToken('two'));
    });
  });

  describe('timingSafeEqualHex', () => {
    it('matches identical digests', () => {
      const hash = hashToken('value');
      expect(timingSafeEqualHex(hash, hash)).toBe(true);
    });

    it('rejects different digests of equal length', () => {
      expect(timingSafeEqualHex(hashToken('a'), hashToken('b'))).toBe(false);
    });

    it('returns false for malformed input rather than throwing on a length mismatch', () => {
      const hash = hashToken('value');

      // Each of these would make `timingSafeEqual` throw if passed a short buffer.
      expect(timingSafeEqualHex('', hash)).toBe(false);
      expect(timingSafeEqualHex('abc', hash)).toBe(false);
      expect(timingSafeEqualHex(hash.slice(0, 32), hash)).toBe(false);
      expect(timingSafeEqualHex('Z'.repeat(64), hash)).toBe(false);
      expect(timingSafeEqualHex(hash.toUpperCase(), hash)).toBe(false);
      expect(timingSafeEqualHex(undefined as unknown as string, hash)).toBe(false);
      expect(timingSafeEqualHex(hash, null as unknown as string)).toBe(false);
    });
  });

  describe('matchesTokenHash', () => {
    it('accepts the token that produced the stored digest', () => {
      const token = generateToken();
      expect(matchesTokenHash(token, hashToken(token))).toBe(true);
    });

    it('rejects any other token, including near matches', () => {
      const token = generateToken();
      const stored = hashToken(token);

      expect(matchesTokenHash(generateToken(), stored)).toBe(false);
      expect(matchesTokenHash(`${token}x`, stored)).toBe(false);
      expect(matchesTokenHash(token.slice(0, -1), stored)).toBe(false);
      expect(matchesTokenHash('', stored)).toBe(false);
    });
  });

  describe('generateRequestId', () => {
    it('produces a unique uuid', () => {
      const ids = new Set(Array.from({ length: 100 }, () => generateRequestId()));
      expect(ids.size).toBe(100);
      expect([...ids][0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/);
    });
  });
});
