import { ForbiddenException } from '@nestjs/common';
import { DealStage, Role } from '@prisma/client';
import { assertStageChange, closedAtFor, assertPositiveValue } from './deal-stage.rules';

describe('assertStageChange', () => {
  it('treats the same stage as a no-op', () => {
    expect(assertStageChange(DealStage.PROPOSAL, DealStage.PROPOSAL, Role.SALES_REP)).toBe(false);
  });

  it('lets a rep move between open stages, including to Won or Lost', () => {
    expect(assertStageChange(DealStage.NEW_OPPORTUNITY, DealStage.PROPOSAL, Role.SALES_REP)).toBe(true);
    expect(assertStageChange(DealStage.NEGOTIATION, DealStage.WON, Role.SALES_REP)).toBe(true);
    expect(assertStageChange(DealStage.PROPOSAL, DealStage.LOST, Role.SALES_REP)).toBe(true);
  });

  it('stops a rep from reopening a closed deal', () => {
    expect(() => assertStageChange(DealStage.WON, DealStage.NEGOTIATION, Role.SALES_REP)).toThrow(ForbiddenException);
    expect(() => assertStageChange(DealStage.LOST, DealStage.PROPOSAL, Role.SALES_REP)).toThrow(ForbiddenException);
  });

  it('lets an admin reopen a closed deal', () => {
    expect(assertStageChange(DealStage.WON, DealStage.NEGOTIATION, Role.ADMIN)).toBe(true);
  });
});

describe('closedAtFor', () => {
  const now = new Date('2026-12-18T00:00:00Z');
  const earlier = new Date('2026-12-01T00:00:00Z');

  it('sets closedAt when a deal closes and keeps the original close time', () => {
    expect(closedAtFor(DealStage.WON, null, now)).toEqual(now);
    expect(closedAtFor(DealStage.LOST, earlier, now)).toEqual(earlier);
  });

  it('clears closedAt for open stages', () => {
    expect(closedAtFor(DealStage.PROPOSAL, earlier, now)).toBeNull();
  });
});

describe('assertPositiveValue', () => {
  it('rejects negative and non-finite values', () => {
    expect(() => assertPositiveValue(-1)).toThrow();
    expect(() => assertPositiveValue(Number.NaN)).toThrow();
    expect(() => assertPositiveValue(0)).not.toThrow();
  });
});
