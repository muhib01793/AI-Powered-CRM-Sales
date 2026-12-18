import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { DealStage, Role } from '@prisma/client';

export const OPEN_STAGES: readonly DealStage[] = [
  DealStage.NEW_OPPORTUNITY,
  DealStage.IN_DISCUSSION,
  DealStage.PROPOSAL,
  DealStage.NEGOTIATION,
];

export const CLOSED_STAGES: readonly DealStage[] = [DealStage.WON, DealStage.LOST];

export const isClosedStage = (stage: DealStage): boolean => CLOSED_STAGES.includes(stage);
export const isOpenStage = (stage: DealStage): boolean => OPEN_STAGES.includes(stage);

/**
 * Stage-change rules (pure, unit tested):
 *  - Open stages may move freely between each other, including to Won or Lost.
 *  - A closed deal (Won/Lost) can only be reopened by an Admin.
 *  - Setting the same stage again is a no-op and is allowed.
 *
 * Returns true when the stage actually changes. Throws when the change is not allowed.
 */
export function assertStageChange(from: DealStage, to: DealStage, role: Role): boolean {
  if (from === to) return false;
  if (isClosedStage(from) && role !== Role.ADMIN) {
    throw new ForbiddenException(`Only admins can move a ${from.toLowerCase()} deal to another stage`);
  }
  return true;
}

/** Won/Lost deals record the moment they closed; open stages clear it. */
export function closedAtFor(stage: DealStage, previous: Date | null, now: Date): Date | null {
  if (isClosedStage(stage)) return previous ?? now;
  return null;
}

export function assertPositiveValue(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new BadRequestException('Deal value must be a non-negative number');
  }
}
