import type { AuditLogDto } from '@aura/contracts';

const SENSITIVE_KEY_PATTERN =
  /pass|secret|token|cookie|authorization|api[-_]?key|credential|session|private[-_]?key|hash/i;

const MAX_DEPTH = 3;
const MAX_ENTRIES = 50;
const MAX_STRING_LENGTH = 512;

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value) || typeof value === 'boolean' ? value : null;
  }
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? value.slice(0, MAX_STRING_LENGTH) : value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value !== 'object') {
    return String(value).slice(0, MAX_STRING_LENGTH);
  }

  if (seen.has(value)) return '[Circular]';
  if (depth >= MAX_DEPTH) return '[Truncated]';

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.slice(0, MAX_ENTRIES).map((item) => sanitizeValue(item, depth + 1, seen));
    }

    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) continue;
      if (count >= MAX_ENTRIES) break;
      out[key] = sanitizeValue(nested, depth + 1, seen);
      count += 1;
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

export function sanitizeAuditMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return null;
  }
  const result = sanitizeValue(metadata, 0, new WeakSet<object>());
  return result && typeof result === 'object' && !Array.isArray(result)
    ? (result as Record<string, unknown>)
    : null;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatAuditLogsCsv(rows: AuditLogDto[]): string {
  const header = [
    'id',
    'createdAt',
    'actorType',
    'actorEmail',
    'action',
    'result',
    'targetType',
    'targetId',
    'ip',
    'requestId',
    'metadata',
  ].join(',');

  const lines = rows.map((row) =>
    [
      row.id,
      row.createdAt,
      row.actorType,
      row.actorEmail,
      row.action,
      row.result,
      row.targetType,
      row.targetId,
      row.ip,
      row.requestId,
      row.metadata ? JSON.stringify(row.metadata) : '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return `${header}\n${lines.join('\n')}${lines.length > 0 ? '\n' : ''}`;
}
