import { buildOrderBy, paginate, toSkipTake } from './pagination';

describe('pagination helpers', () => {
  it('computes skip and take from page and pageSize', () => {
    expect(toSkipTake({ page: 3, pageSize: 20 })).toEqual({ skip: 40, take: 20 });
  });

  it('reports total pages, with at least one page even when empty', () => {
    expect(paginate([], 0, 1, 20).meta.totalPages).toBe(1);
    expect(paginate([], 41, 1, 20).meta.totalPages).toBe(3);
  });

  it('only sorts by whitelisted fields and falls back otherwise', () => {
    const allowed = ['name', 'createdAt'] as const;
    expect(buildOrderBy('name', 'asc', allowed, 'createdAt')).toEqual({ name: 'asc' });
    expect(buildOrderBy('passwordHash', 'asc', allowed, 'createdAt')).toEqual({ createdAt: 'asc' });
    expect(buildOrderBy(undefined, undefined, allowed, 'createdAt')).toEqual({ createdAt: 'desc' });
  });
});
