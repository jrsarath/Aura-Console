import { describeRetention, logRetentionPolicy, retentionCutoff, retentionPolicy, retentionWindow, type RetentionPolicy } from '@utils/retention';

/**
 * Retention configuration.
 *
 * The tests exist as much to pin the *absence* of behaviour as its presence: retention is configured and
 * reported, but nothing is deleted automatically. A typo in the environment must keep data, not discard
 * it, which is what `retentionWindow` encodes.
 */
describe('retention', () => {
  describe('retentionWindow', () => {
    it('treats zero, negatives and non-numbers as "keep indefinitely"', () => {
      for (const value of [0, -1, -365, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(retentionWindow(value)).toBeNull();
      }
    });

    it('accepts positive day counts and floors fractions', () => {
      expect(retentionWindow(1)).toBe(1);
      expect(retentionWindow(30)).toBe(30);
      expect(retentionWindow(30.9)).toBe(30);
    });
  });

  describe('retentionCutoff', () => {
    it('returns null when the window is unbounded', () => {
      expect(retentionCutoff(null)).toBeNull();
    });

    it('subtracts the window from the reference instant', () => {
      const now = new Date('2026-03-31T12:00:00.000Z');

      expect(retentionCutoff(30, now)?.toISOString()).toBe('2026-03-01T12:00:00.000Z');
      expect(retentionCutoff(1, now)?.toISOString()).toBe('2026-03-30T12:00:00.000Z');
    });
  });

  describe('describeRetention', () => {
    it('describes a policy with explicit windows', () => {
      const policy: RetentionPolicy = {
        applicationLogFiles: 7,
        otaLogDays: 90,
        downloadRecordDays: null,
        auditLogDays: 365,
      };

      const description = describeRetention(policy);

      expect(description).toContain('newest 7 rotated file(s) per level');
      expect(description).toContain('device OTA text logs: 90 days');
      expect(description).toContain('download records: kept indefinitely');
      expect(description).toContain('audit records: 365 days');
    });
  });

  describe('retentionPolicy', () => {
    it('defaults to the documented behaviour: rotated application logs are bounded, nothing else is', () => {
      expect(retentionPolicy.applicationLogFiles).toBe(30);
      expect(retentionPolicy.otaLogDays).toBeNull();
      expect(retentionPolicy.downloadRecordDays).toBeNull();
      expect(retentionPolicy.auditLogDays).toBeNull();
    });

    it('maps every non-positive configured day count to "kept indefinitely"', () => {
      // Defaults are 0 in `.env.test.local`; the point is that 0 never means "delete everything".
      for (const days of [retentionPolicy.otaLogDays, retentionPolicy.downloadRecordDays, retentionPolicy.auditLogDays]) {
        expect(days === null || days > 0).toBe(true);
      }
    });
  });

  describe('logRetentionPolicy', () => {
    it('reports the policy at start-up without deleting anything', () => {
      expect(() => logRetentionPolicy()).not.toThrow();
      expect(() => logRetentionPolicy({ ...retentionPolicy, otaLogDays: 90 })).not.toThrow();
    });
  });
});
