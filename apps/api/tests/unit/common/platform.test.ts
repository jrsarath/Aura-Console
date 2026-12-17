import { Writable } from 'node:stream';
import { isUuid } from '@aura/contracts';
import { describe, expect, it } from 'vitest';
import { generateUuidV7 } from '@/common/utils/id';
import { loadAppConfig } from '@/config/env.schema';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { createAppLogger } from '@/infrastructure/logger/logger';
import { assertSeedAllowed } from '../../../scripts/seed';

describe('Platform primitives (M0)', () => {
  it('generates valid, monotonically ordered RFC 9562 UUIDv7 values', () => {
    const ids = Array.from({ length: 20 }, () => generateUuidV7());
    for (const id of ids) {
      expect(isUuid(id)).toBe(true);
      expect(id[14]).toBe('7');
    }
    const sorted = [...ids].sort();
    expect(ids).toEqual(sorted);
    expect(new Set(ids).size).toBe(20);
  });

  it('redacts Authorization, Cookie, password, token, and privateKey fields from logs', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _enc, cb) {
        lines.push(chunk.toString('utf8'));
        cb();
      },
    });

    const config = loadAppConfig({ NODE_ENV: 'test' });
    const logger = createAppLogger(config, sink);

    logger.info(
      {
        req: {
          headers: {
            authorization: 'Bearer super-secret-token',
            cookie: 'aura_session=secret-cookie',
          },
        },
        payload: {
          password: 'my-secret-password',
          privateKey: '-----BEGIN PRIVATE KEY-----',
          passcode: 20202021,
          safeField: 'visible',
        },
      },
      'test redaction',
    );

    const output = lines.join('');
    expect(output).not.toContain('super-secret-token');
    expect(output).not.toContain('secret-cookie');
    expect(output).not.toContain('my-secret-password');
    expect(output).not.toContain('BEGIN PRIVATE KEY');
    expect(output).not.toContain('20202021');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('visible');
  });

  it('round-trips opaque pagination cursors and rejects malformed cursors', () => {
    const id = generateUuidV7();
    const createdAt = new Date('2026-12-18T00:00:00.000Z');
    const encoded = encodeCursor({ createdAt, id });
    const decoded = decodeCursor(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(id);
    expect(decoded?.createdAt.toISOString()).toBe(createdAt.toISOString());
    expect(decodeCursor('not-valid-base64')).toBeNull();
  });

  it('refuses to run development seed in production mode', () => {
    expect(() => assertSeedAllowed('development')).not.toThrow();
    expect(() => assertSeedAllowed('test')).not.toThrow();
    expect(() => assertSeedAllowed('production')).toThrow(/NODE_ENV=production/);
  });
});
