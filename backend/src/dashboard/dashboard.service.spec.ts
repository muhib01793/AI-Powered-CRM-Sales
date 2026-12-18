import { BadRequestException } from '@nestjs/common';
import { resolveRange } from './dashboard.service';

const NOW = new Date('2026-12-18T10:00:00Z');

describe('resolveRange', () => {
  it('defaults to the last 30 days ending now', () => {
    const { from, to } = resolveRange({}, NOW);
    expect(to).toEqual(NOW);
    expect((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)).toBe(30);
  });

  it('expands an end date to the end of that day', () => {
    const { to } = resolveRange({ from: '2026-12-01', to: '2026-12-10' }, NOW);
    expect(to.toISOString()).toBe('2026-12-10T23:59:59.999Z');
  });

  it('rejects a start date after the end date', () => {
    expect(() => resolveRange({ from: '2026-12-10', to: '2026-12-01' }, NOW)).toThrow(BadRequestException);
  });

  it('rejects unparseable dates', () => {
    expect(() => resolveRange({ from: 'not-a-date', to: '2026-12-01' }, NOW)).toThrow(BadRequestException);
  });
});
