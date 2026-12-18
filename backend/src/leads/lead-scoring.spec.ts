import { LeadPriority, LeadSource, LeadStatus } from '@prisma/client';
import { computeLeadScore, LeadScoreInput } from './lead-scoring';

const NOW = new Date('2026-12-18T12:00:00Z');

function input(overrides: Partial<LeadScoreInput> = {}): LeadScoreInput {
  return {
    status: LeadStatus.NEW,
    priority: LeadPriority.LOW,
    source: LeadSource.OTHER,
    hasEmail: false,
    hasPhone: false,
    hasCompany: false,
    activityCount: 0,
    openDealCount: 0,
    lastActivityAt: null,
    now: NOW,
    ...overrides,
  };
}

describe('computeLeadScore', () => {
  it('scores a bare new low-priority lead low, with explanations', () => {
    const result = computeLeadScore(input());
    expect(result.score).toBe(10); // low priority (5) + other source (5)
    expect(result.likelihood).toBe('low');
    expect(result.factors.map((f) => f.label)).toEqual(
      expect.arrayContaining(['Priority is low', 'Source is other']),
    );
  });

  it('gives every factor a visible, positive point value', () => {
    const result = computeLeadScore(input({ hasEmail: true, hasPhone: true }));
    expect(result.factors.every((f) => f.points > 0)).toBe(true);
  });

  it('counts at most five interactions toward engagement', () => {
    const five = computeLeadScore(input({ activityCount: 5 }));
    const twenty = computeLeadScore(input({ activityCount: 20 }));
    expect(five.score).toBe(twenty.score);
    const engagement = twenty.factors.find((f) => f.label.includes('interaction'));
    expect(engagement?.points).toBe(20);
  });

  it('awards the recency factor only within 14 days', () => {
    const recent = computeLeadScore(input({ lastActivityAt: new Date('2026-12-10T00:00:00Z') }));
    const stale = computeLeadScore(input({ lastActivityAt: new Date('2026-10-01T00:00:00Z') }));
    expect(recent.factors.some((f) => f.label.startsWith('Interaction within'))).toBe(true);
    expect(stale.factors.some((f) => f.label.startsWith('Interaction within'))).toBe(false);
  });

  it('caps the score at 100 and maps high scores to a high likelihood', () => {
    const result = computeLeadScore(
      input({
        status: LeadStatus.QUALIFIED,
        priority: LeadPriority.HIGH,
        source: LeadSource.REFERRAL,
        hasEmail: true,
        hasPhone: true,
        hasCompany: true,
        activityCount: 5,
        openDealCount: 1,
        lastActivityAt: NOW,
      }),
    );
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.likelihood).toBe('high');
  });

  it('returns zero for lost leads and a fixed result for converted leads', () => {
    expect(computeLeadScore(input({ status: LeadStatus.LOST, priority: LeadPriority.HIGH })).score).toBe(0);
    const converted = computeLeadScore(input({ status: LeadStatus.CONVERTED }));
    expect(converted.score).toBe(100);
    expect(converted.likelihood).toBe('high');
  });
});
