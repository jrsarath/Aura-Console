/**
 * Shared query-string handling for the paginated admin endpoints.
 *
 * Parsing lives here rather than in DTOs because the values arrive as strings, may be absent, and
 * must be clamped. Every list endpoint funnels through `parsePagination` so a hostile
 * `pageSize=1000000` cannot be used to exhaust memory or the database.
 */

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export interface Pagination {
  page: number;
  pageSize: number;
  skip: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface RawPaginationQuery {
  page?: unknown;
  pageSize?: unknown;
}

const toPositiveInt = (value: unknown, fallback: number): number => {
  if (typeof value !== 'string' && typeof value !== 'number') return fallback;

  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;

  return Math.floor(parsed);
};

export const parsePagination = (query: RawPaginationQuery = {}, maxPageSize: number = MAX_PAGE_SIZE): Pagination => {
  const page = toPositiveInt(query.page, 1);
  const pageSize = Math.min(toPositiveInt(query.pageSize, DEFAULT_PAGE_SIZE), maxPageSize);

  return { page, pageSize, skip: (page - 1) * pageSize };
};

export const toPage = <T>(items: T[], total: number, pagination: Pagination): Paged<T> => ({
  items,
  page: pagination.page,
  pageSize: pagination.pageSize,
  total,
  totalPages: total === 0 ? 0 : Math.ceil(total / pagination.pageSize),
});

/**
 * Escapes a user-supplied string for safe use inside a RegExp. Without this, a search box would be
 * a trivial ReDoS vector (e.g. `((((((((a+)+)+)+)+)+)+)+`).
 */
export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Builds an inclusive date-range filter from optional ISO strings, ignoring unparseable input. */
export const parseDateRange = (from?: unknown, to?: unknown): { $gte?: Date; $lte?: Date } | null => {
  const range: { $gte?: Date; $lte?: Date } = {};

  const fromDate = typeof from === 'string' ? new Date(from) : null;
  if (fromDate && !Number.isNaN(fromDate.getTime())) range.$gte = fromDate;

  const toDate = typeof to === 'string' ? new Date(to) : null;
  if (toDate && !Number.isNaN(toDate.getTime())) range.$lte = toDate;

  return Object.keys(range).length > 0 ? range : null;
};
