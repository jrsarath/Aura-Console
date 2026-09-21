import { byVersionDescending, compareVersionStrings } from '@utils/version';

/**
 * These semantics are shared with the device-facing `/aura` endpoints: the dashboard must never claim
 * a different artifact is "latest" than the one devices download. They were extracted verbatim from
 * `OTAService`, and these tests pin the behaviour so the extraction cannot silently drift.
 */
describe('compareVersionStrings', () => {
  it('compares numeric components as numbers, not as strings', () => {
    expect(compareVersionStrings('10', '2')).toBeGreaterThan(0);
    expect(compareVersionStrings('2', '10')).toBeLessThan(0);
    expect(compareVersionStrings('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersionStrings('1.9.0', '1.10.0')).toBeLessThan(0);
  });

  it('returns 0 for identical values', () => {
    expect(compareVersionStrings('2.1.3', '2.1.3')).toBe(0);
    expect(compareVersionStrings('2', '2')).toBe(0);
  });

  describe('numeric tie-break', () => {
    /**
     * Important and slightly surprising: when every numeric component ties, the comparison falls
     * through to `localeCompare` on the original strings. It is therefore *not* zero-padding — '1.0'
     * and '1.0.0' reduce to the same numbers but are not equal.
     *
     * This is pre-existing behaviour that devices already depend on, so it is pinned rather than
     * "fixed": altering it would change which artifact `/aura` serves as latest.
     */
    it('does not treat a shorter version as equal, despite identical numeric components', () => {
      expect(compareVersionStrings('1.0', '1.0.0')).not.toBe(0);
      expect(compareVersionStrings('1.2', '1.2.0')).not.toBe(0);
    });

    it('distinguishes names that reduce to the same numbers', () => {
      expect(compareVersionStrings('firmware-1.2.3', 'firmware_1.2.3')).not.toBe(0);
    });

    it('still orders equal-prefix versions by their trailing component', () => {
      // '1' vs '1.0.1': numeric arrays are [1] and [1,0,1], and the second is greater.
      expect(compareVersionStrings('1', '1.0.1')).toBeLessThan(0);
      expect(compareVersionStrings('1.0.1', '1')).toBeGreaterThan(0);
    });
  });

  describe('null and empty handling', () => {
    it('treats two absent values as equal', () => {
      expect(compareVersionStrings(null, null)).toBe(0);
      expect(compareVersionStrings(undefined, undefined)).toBe(0);
      expect(compareVersionStrings('', '')).toBe(0);
    });

    it('treats an absent value as lower than a present one', () => {
      expect(compareVersionStrings(null, '2')).toBeLessThan(0);
      expect(compareVersionStrings(undefined, '0')).toBeLessThan(0);
      expect(compareVersionStrings('2', null)).toBeGreaterThan(0);
      expect(compareVersionStrings('0', undefined)).toBeGreaterThan(0);
    });
  });

  it('falls back to locale comparison when every numeric component ties', () => {
    expect(compareVersionStrings('revA', 'revB')).toBeLessThan(0);
    expect(compareVersionStrings('revB', 'revA')).toBeGreaterThan(0);
    expect(compareVersionStrings('revA', 'revA')).toBe(0);
  });

  it('is antisymmetric', () => {
    const pairs: Array<[string, string]> = [
      ['1', '2'],
      ['2', '10'],
      ['1.9.0', '1.10.0'],
      ['revA', 'revB'],
    ];

    for (const [a, b] of pairs) {
      expect(Math.sign(compareVersionStrings(a, b))).toBe(-Math.sign(compareVersionStrings(b, a)));
    }
  });
});

describe('byVersionDescending', () => {
  it('orders a version list newest first', () => {
    const revisions = ['1.0.0', '10.0.0', '2.0.0', null, '1.9.0'];
    const sorted = [...revisions].sort(byVersionDescending);

    expect(sorted).toEqual(['10.0.0', '2.0.0', '1.9.0', '1.0.0', null]);
  });

  it('matches the inline expression it replaced in OTAService', () => {
    const values = ['1.0', '2', null, '', '10.0', 'revA'];

    for (const a of values) {
      for (const b of values) {
        // The original code was: sort((a, b) => compareVersionStrings(b.hardwareRevision || '', a.hardwareRevision || ''))
        const original = compareVersionStrings(b || '', a || '');
        expect(Math.sign(byVersionDescending(a, b))).toBe(Math.sign(original));
      }
    }
  });

  it('picks the numerically greatest revision as the head, which is what findLatest relies on', () => {
    const entries = [{ hardwareRevision: '2' }, { hardwareRevision: '10' }, { hardwareRevision: '1.9.0' }];
    const sorted = [...entries].sort((a, b) => byVersionDescending(a.hardwareRevision, b.hardwareRevision));

    expect(sorted[0].hardwareRevision).toBe('10');
  });
});
