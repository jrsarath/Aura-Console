import { DEFAULT_PAGE_SIZE, escapeRegex, MAX_PAGE_SIZE, parseDateRange, parsePagination, toPage } from '@utils/pagination';

describe('parsePagination', () => {
  it('defaults to page 1 with the default page size', () => {
    expect(parsePagination()).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, skip: 0 });
    expect(parsePagination({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, skip: 0 });
  });

  it('parses string values, as they arrive from a query string', () => {
    expect(parsePagination({ page: '3', pageSize: '10' })).toEqual({ page: 3, pageSize: 10, skip: 20 });
  });

  it('clamps pageSize so a hostile value cannot exhaust memory', () => {
    expect(parsePagination({ pageSize: '1000000' }).pageSize).toBe(MAX_PAGE_SIZE);
    expect(parsePagination({ pageSize: '1000000' }).pageSize).toBe(100);
  });

  it('accepts an explicit page size cap', () => {
    expect(parsePagination({ pageSize: '50' }, 10).pageSize).toBe(10);
  });

  it('falls back to defaults for junk input', () => {
    const junk: unknown[] = ['', 'abc', '-1', '0', 'NaN', 'Infinity', null, undefined, {}, [], '1e5'];

    for (const page of junk) {
      expect(parsePagination({ page: page as string }).page).toBe(1);
    }
  });

  it('truncates fractional input rather than producing a fractional skip', () => {
    const parsed = parsePagination({ page: '2.9', pageSize: '10.7' });
    expect(parsed.page).toBe(2);
    expect(parsed.pageSize).toBe(10);
    expect(Number.isInteger(parsed.skip)).toBe(true);
  });

  it('computes skip from page and size', () => {
    expect(parsePagination({ page: '1', pageSize: '25' }).skip).toBe(0);
    expect(parsePagination({ page: '4', pageSize: '25' }).skip).toBe(75);
  });
});

describe('toPage', () => {
  it('wraps items with the pagination envelope', () => {
    const pagination = parsePagination({ page: '2', pageSize: '10' });
    const page = toPage(['a', 'b'], 42, pagination);

    expect(page).toEqual({ items: ['a', 'b'], page: 2, pageSize: 10, total: 42, totalPages: 5 });
  });

  it('reports zero pages for an empty result', () => {
    expect(toPage([], 0, parsePagination()).totalPages).toBe(0);
  });

  it('rounds a partial final page up', () => {
    expect(toPage([], 41, parsePagination({ pageSize: '10' })).totalPages).toBe(5);
  });
});

describe('escapeRegex', () => {
  it('neutralises regex metacharacters', () => {
    expect(escapeRegex('a.b*c?')).toBe('a\\.b\\*c\\?');
    expect(escapeRegex('(a)+')).toBe('\\(a\\)\\+');
    expect(escapeRegex('a|b')).toBe('a\\|b');
    expect(escapeRegex('[x]')).toBe('\\[x\\]');
    expect(escapeRegex('^$')).toBe('\\^\\$');
  });

  it('leaves ordinary text untouched', () => {
    expect(escapeRegex('climate 2.0.1')).toBe('climate 2\\.0\\.1');
  });

  it('defuses a catastrophic-backtracking payload by making it a literal', () => {
    const payload = '(((((((((a+)+)+)+)+)+)+)+)+';
    expect(new RegExp(escapeRegex(payload)).test('aaaaaaaaaaaaaaaaaaaaaaaaX')).toBe(false);
  });
});

describe('parseDateRange', () => {
  it('returns null when no usable bound is supplied', () => {
    expect(parseDateRange()).toBeNull();
    expect(parseDateRange('', '')).toBeNull();
    expect(parseDateRange('not-a-date', 'also-not')).toBeNull();
    expect(parseDateRange(undefined, 42)).toBeNull();
  });

  it('builds an inclusive range from ISO strings', () => {
    const range = parseDateRange('2026-01-01T00:00:00.000Z', '2026-01-31T23:59:59.000Z');

    expect(range?.$gte?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(range?.$lte?.toISOString()).toBe('2026-01-31T23:59:59.000Z');
  });

  it('supports an open-ended range', () => {
    expect(parseDateRange('2026-01-01T00:00:00.000Z')?.$lte).toBeUndefined();
    expect(parseDateRange(undefined, '2026-01-31T00:00:00.000Z')?.$gte).toBeUndefined();
  });

  it('ignores an unparseable bound while keeping the valid one', () => {
    const range = parseDateRange('2026-01-01T00:00:00.000Z', 'garbage');

    expect(range?.$gte?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(range?.$lte).toBeUndefined();
  });
});
