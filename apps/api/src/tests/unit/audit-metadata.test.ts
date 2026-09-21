import { sanitizeMetadata } from '@modules/audit/audit.service';

/**
 * Audit metadata is written from request-scoped values and later rendered in the admin UI, so it must
 * be bounded in size and free of credential-shaped fields. These tests pin the redaction rules.
 */
describe('sanitizeMetadata', () => {
  it('returns an empty object for absent or non-object input', () => {
    expect(sanitizeMetadata(undefined)).toEqual({});
    expect(sanitizeMetadata(null)).toEqual({});
    expect(sanitizeMetadata('a string' as unknown as Record<string, unknown>)).toEqual({});
    expect(sanitizeMetadata(['an', 'array'] as unknown as Record<string, unknown>)).toEqual({});
    expect(sanitizeMetadata(42 as unknown as Record<string, unknown>)).toEqual({});
  });

  it('keeps ordinary values', () => {
    expect(sanitizeMetadata({ action: 'sign', size: 1024, ok: true, nothing: null })).toEqual({
      action: 'sign',
      size: 1024,
      ok: true,
      nothing: null,
    });
  });

  it('drops keys that could carry credentials', () => {
    const sanitized = sanitizeMetadata({
      password: 'hunter2',
      newPassword: 'hunter3',
      currentPassword: 'hunter4',
      token: 'abc',
      csrfToken: 'abc',
      secret: 'abc',
      authorization: 'Bearer abc',
      cookie: 'aura_session=abc',
      privateKey: '-----BEGIN',
      privateKeyPem: '-----BEGIN',
      apiKey: 'abc',
      api_key: 'abc',
      credential: 'abc',
      sessionTokenHash: 'abc',
      passwordHash: 'abc',
      keepMe: 'visible',
    });

    expect(sanitized).toEqual({ keepMe: 'visible' });
  });

  it('redacts sensitive keys at every level of nesting', () => {
    const sanitized = sanitizeMetadata({
      request: { headers: { authorization: 'Bearer abc', accept: 'application/json' }, password: 'nope' },
    });

    expect(sanitized).toEqual({ request: { headers: { accept: 'application/json' } } });
  });

  it('redacts sensitive keys inside arrays of objects', () => {
    const sanitized = sanitizeMetadata({
      entries: [
        { token: 'abc', name: 'first' },
        { secret: 'abc', name: 'second' },
      ],
    });

    expect(sanitized).toEqual({ entries: [{ name: 'first' }, { name: 'second' }] });
  });

  it('truncates long strings and marks the cut', () => {
    const sanitized = sanitizeMetadata({ note: 'x'.repeat(1000) }) as { note: string };

    expect(sanitized.note).toHaveLength(513); // 512 characters plus the ellipsis
    expect(sanitized.note.endsWith('…')).toBe(true);
  });

  it('caps nesting depth instead of recursing indefinitely', () => {
    const deep = { l1: { l2: { l3: { l4: { l5: 'too deep' } } } } };
    const sanitized = sanitizeMetadata(deep) as { l1: { l2: { l3: unknown } } };

    expect(sanitized.l1.l2.l3).toBe('[truncated]');
  });

  it('caps the number of array items', () => {
    const sanitized = sanitizeMetadata({ items: Array.from({ length: 200 }, (_, index) => index) }) as { items: number[] };

    expect(sanitized.items).toHaveLength(50);
  });

  it('caps the number of keys', () => {
    const wide: Record<string, number> = {};
    for (let i = 0; i < 200; i++) wide[`key${i}`] = i;

    expect(Object.keys(sanitizeMetadata(wide))).toHaveLength(50);
  });

  it('normalises non-JSON primitives so a document write cannot fail', () => {
    const sanitized = sanitizeMetadata({
      when: new Date('2026-01-01T00:00:00.000Z'),
      big: BigInt('9007199254740993'),
      notANumber: Number.NaN,
      infinite: Number.POSITIVE_INFINITY,
      fn: () => 'nope',
      symbol: Symbol('nope'),
    });

    expect(sanitized).toEqual({
      when: '2026-01-01T00:00:00.000Z',
      big: '9007199254740993',
      notANumber: null,
      infinite: null,
      fn: null,
      symbol: null,
    });
  });

  it('does not mutate the input', () => {
    const input = { password: 'hunter2', nested: { token: 'abc' } };
    sanitizeMetadata(input);

    expect(input).toEqual({ password: 'hunter2', nested: { token: 'abc' } });
  });
});
