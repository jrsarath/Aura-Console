import { isUuid } from '@aura/contracts';
import { sql } from 'drizzle-orm';
import { check, type AnyPgColumn } from 'drizzle-orm/pg-core';

export function enumCheck(constraintName: string, column: AnyPgColumn, values: readonly string[]) {
  const quoted = values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
  return check(constraintName, sql`${column} IN (${sql.raw(quoted)})`);
}

export interface PaginationCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(cursor: PaginationCursor): string {
  const payload = JSON.stringify({
    t: cursor.createdAt.toISOString(),
    id: cursor.id,
  });
  return Buffer.from(payload, 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): PaginationCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      t?: unknown;
      id?: unknown;
    };
    if (typeof parsed.t !== 'string' || !isUuid(parsed.id)) {
      return null;
    }
    const createdAt = new Date(parsed.t);
    if (Number.isNaN(createdAt.getTime())) {
      return null;
    }
    return { createdAt, id: parsed.id };
  } catch {
    return null;
  }
}
