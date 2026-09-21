import { describe, expect, it } from 'vitest';
import { formatBytes, formatDateTime, formatHardwareRevision, formatNumber, formatRelativeTime, isExpired, shortenMiddle } from '@/lib/format';

describe('formatBytes', () => {
  it('renders zero and small values in bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('uses binary prefixes, which is what firmware sizes are quoted in', () => {
    expect(formatBytes(1024)).toBe('1.0 KiB');
    expect(formatBytes(1536)).toBe('1.5 KiB');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MiB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MiB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.0 GiB');
  });

  it('drops the decimal once the value is large enough not to need it', () => {
    expect(formatBytes(15 * 1024)).toBe('15 KiB');
  });

  it('renders an em dash for absent or nonsensical input rather than NaN', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(Number.NaN)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatNumber', () => {
  it('groups thousands', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
  });

  it('renders an em dash for absent input', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—');
  });
});

describe('date formatting', () => {
  const iso = '2026-03-04T15:04:05.000Z';

  it('formats an ISO timestamp', () => {
    expect(formatDateTime(iso)).toMatch(/2026/);
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDateTime('')).toBe('—');
  });

  it('describes a past timestamp relative to now', () => {
    const now = new Date('2026-03-04T18:04:05.000Z');
    expect(formatRelativeTime(iso, now)).toMatch(/3 hours ago/);
  });

  it('describes a recent timestamp as seconds ago', () => {
    const now = new Date('2026-03-04T15:04:35.000Z');
    expect(formatRelativeTime(iso, now)).toMatch(/30 seconds ago/);
  });

  it('renders an em dash for absent input', () => {
    expect(formatRelativeTime(null)).toBe('—');
    expect(formatRelativeTime('nonsense')).toBe('—');
  });

  it('treats an unparseable or past expiry as expired', () => {
    expect(isExpired(null)).toBe(true);
    expect(isExpired('not-a-date')).toBe(true);
    expect(isExpired('2020-01-01T00:00:00.000Z', new Date('2026-01-01T00:00:00.000Z'))).toBe(true);
    expect(isExpired('2027-01-01T00:00:00.000Z', new Date('2026-01-01T00:00:00.000Z'))).toBe(false);
  });
});

describe('shortenMiddle', () => {
  it('keeps both ends of a long value so two digests can be compared by eye', () => {
    const digest = 'a'.repeat(32) + 'b'.repeat(32);
    const shortened = shortenMiddle(digest, 8, 8);

    expect(shortened.startsWith('a'.repeat(8))).toBe(true);
    expect(shortened.endsWith('b'.repeat(8))).toBe(true);
    expect(shortened).toContain('…');
    expect(shortened.length).toBeLessThan(digest.length);
  });

  it('leaves short values untouched', () => {
    expect(shortenMiddle('sha256:abcd')).toBe('sha256:abcd');
  });

  it('renders an em dash for absent input', () => {
    expect(shortenMiddle(null)).toBe('—');
    expect(shortenMiddle('')).toBe('—');
  });
});

describe('formatHardwareRevision', () => {
  it('labels the legacy layout explicitly', () => {
    expect(formatHardwareRevision(null)).toBe('unversioned');
    expect(formatHardwareRevision('')).toBe('unversioned');
    expect(formatHardwareRevision(undefined)).toBe('unversioned');
  });

  it('passes a real revision through', () => {
    expect(formatHardwareRevision('2.0')).toBe('2.0');
    expect(formatHardwareRevision('rev1')).toBe('rev1');
  });
});
