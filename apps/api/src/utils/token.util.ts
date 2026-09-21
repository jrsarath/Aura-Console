import { createHash, randomBytes, timingSafeEqual, randomUUID } from 'crypto';

/**
 * Opaque token helpers for sessions and CSRF tokens.
 *
 * Tokens are 256 bits of CSPRNG output. Only their SHA-256 digest is persisted, so a database leak
 * does not hand an attacker usable session cookies. SHA-256 (not scrypt) is correct here: the input
 * is already high-entropy, so key stretching adds no security and would cost latency on every
 * authenticated request.
 */

export const TOKEN_BYTES = 32;

export const generateToken = (bytes: number = TOKEN_BYTES): string => randomBytes(bytes).toString('base64url');

export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

const HEX_64 = /^[0-9a-f]{64}$/;

/**
 * Constant-time comparison of two hex digests. Returns false for anything that is not a 64-character
 * lowercase hex string, so a malformed attacker-supplied value cannot cause a length-based throw.
 */
export const timingSafeEqualHex = (candidate: string, expected: string): boolean => {
  if (typeof candidate !== 'string' || typeof expected !== 'string') return false;
  if (!HEX_64.test(candidate) || !HEX_64.test(expected)) return false;

  return timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(expected, 'hex'));
};

/** Convenience wrapper: hashes a presented token and compares it to the stored digest in one step. */
export const matchesTokenHash = (presentedToken: string, storedHash: string): boolean => timingSafeEqualHex(hashToken(presentedToken), storedHash);

export const generateRequestId = (): string => randomUUID();
