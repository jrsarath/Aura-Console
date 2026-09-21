/**
 * Display formatting helpers.
 *
 * Kept out of components so the same value renders identically everywhere, and so the formatting
 * rules are unit-testable without a DOM.
 */

const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];

/** Binary-prefix byte sizes, e.g. `1.5 MiB`. Firmware sizes are read by engineers, so 1024-based. */
export const formatBytes = (bytes: number | null | undefined): string => {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 0) return '—';
  if (bytes === 0) return '0 B';

  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 ? 0 : value < 10 ? 1 : 0;
  return `${value.toFixed(decimals)} ${UNITS[unitIndex]}`;
};

export const formatNumber = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat().format(value);
};

const parse = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDateTime = (value: string | null | undefined): string => {
  const date = parse(value);
  if (!date) return '—';

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
};

export const formatDate = (value: string | null | undefined): string => {
  const date = parse(value);
  if (!date) return '—';

  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: '2-digit' }).format(date);
};

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
  ['second', 1000],
];

/** Human-friendly age, e.g. `3 hours ago`. Falls back to — for absent or unparseable values. */
export const formatRelativeTime = (value: string | null | undefined, now: Date = new Date()): string => {
  const date = parse(value);
  if (!date) return '—';

  const deltaMs = date.getTime() - now.getTime();
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  for (const [unit, unitMs] of RELATIVE_UNITS) {
    if (Math.abs(deltaMs) >= unitMs) {
      return formatter.format(Math.round(deltaMs / unitMs), unit);
    }
  }

  return formatter.format(0, 'second');
};

export const isExpired = (value: string | null | undefined, now: Date = new Date()): boolean => {
  const date = parse(value);
  return date ? date.getTime() <= now.getTime() : true;
};

/**
 * Shortens a long unbroken string (digest, fingerprint) by keeping both ends, which is what a human
 * needs in order to compare two values. The full value should still be available via `title`.
 */
export const shortenMiddle = (value: string | null | undefined, head = 16, tail = 8): string => {
  if (!value) return '—';
  if (value.length <= head + tail + 1) return value;

  return `${value.slice(0, head)}…${value.slice(-tail)}`;
};

/** `2.0.0` / `rev1` / null are all valid revision labels; null means the legacy layout. */
export const formatHardwareRevision = (revision: string | null | undefined): string => (revision && revision.length > 0 ? revision : 'unversioned');

/**
 * Products are always labelled code-first (`AURS — Aura Sensor`) so an operator scanning a dropdown sees
 * the identifier that matters, not a marketing name that may repeat across revisions.
 */
export const productOptionLabel = (product: { code: string; name: string }): string => `${product.code} — ${product.name}`;
