/**
 * Shared HTTP conventions: request correlation IDs and cursor pagination (Plan §4.5, ★1, ★11).
 */

export const REQUEST_ID_HEADER = 'x-request-id';

/** Accepted inbound request IDs; anything else is replaced by a server-generated UUIDv7. */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

/** Canonical lowercase UUID (any version) as used for internal primary keys. */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PAGINATION_DEFAULT_LIMIT = 50;
export const PAGINATION_MAX_LIMIT = 200;

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}
