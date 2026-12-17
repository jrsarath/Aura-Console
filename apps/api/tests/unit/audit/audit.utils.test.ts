import { describe, expect, it } from 'vitest';
import { sanitizeAuditMetadata } from '@/modules/audit/audit.utils';

describe('sanitizeAuditMetadata (Spec §2.2)', () => {
  it('strips sensitive keys recursively at every allowed depth', () => {
    const cleaned = sanitizeAuditMetadata({
      email: 'ops@aura.local',
      password: 'secret',
      nested: {
        api_key: '123',
        tokenHash: 'abc',
        safe: 'ok',
        deeper: {
          privateKey: 'pem',
          cookie: 'sess',
          ok: 42,
        },
      },
    });

    expect(cleaned).toEqual({
      email: 'ops@aura.local',
      nested: {
        safe: 'ok',
        deeper: {
          ok: 42,
        },
      },
    });
  });

  it('bounds nesting depth to 3, arrays/objects to 50 items, and strings to 512 chars', () => {
    const bigArray = Array.from({ length: 65 }, (_, i) => i);
    const bigString = 'x'.repeat(1000);
    const cleaned = sanitizeAuditMetadata({
      bigArray,
      bigString,
      a: { b: { c: { d: 'too-deep' } } },
    });

    expect((cleaned?.bigArray as number[]).length).toBe(50);
    expect((cleaned?.bigString as string).length).toBe(512);
    expect((cleaned?.a as { b: { c: unknown } }).b.c).toBe('[Truncated]');
  });
});
