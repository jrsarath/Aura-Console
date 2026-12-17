import { randomBytes } from 'node:crypto';

let lastMs = 0;
let lastSeq = 0;

/**
 * Generates an RFC 9562 UUIDv7 (time-ordered, 48-bit unix ms + 12-bit monotonic sequence + 62-bit CSPRNG).
 */
export function generateUuidV7(): string {
  const now = Date.now();
  if (now === lastMs) {
    lastSeq = (lastSeq + 1) & 0x0fff;
  } else {
    lastMs = now;
    lastSeq = 0;
  }

  const bytes = randomBytes(16);

  bytes[0] = (now / 0x10000000000) & 0xff;
  bytes[1] = (now / 0x100000000) & 0xff;
  bytes[2] = (now / 0x1000000) & 0xff;
  bytes[3] = (now / 0x10000) & 0xff;
  bytes[4] = (now / 0x100) & 0xff;
  bytes[5] = now & 0xff;

  bytes[6] = 0x70 | ((lastSeq >> 8) & 0x0f);
  bytes[7] = lastSeq & 0xff;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
