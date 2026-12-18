import { LeadPriority, LeadSource, LeadStatus } from '@prisma/client';

/**
 * Explainable, rule-based lead score (0-100). It uses only CRM data and
 * returns every contributing factor, so a sales rep can see why a lead
 * scored the way it did. It is a pure function so it can be unit tested.
 */
export interface LeadScoreInput {
  status: LeadStatus;
  priority: LeadPriority;
  source: LeadSource;
  hasEmail: boolean;
  hasPhone: boolean;
  hasCompany: boolean;
  activityCount: number;
  openDealCount: number;
  lastActivityAt: Date | null;
  now: Date;
}

export type Likelihood = 'high' | 'medium' | 'low';

export interface LeadScoreResult {
  score: number;
  likelihood: Likelihood;
  factors: { label: string; points: number }[];
}

const PRIORITY_POINTS: Record<LeadPriority, number> = { HIGH: 25, MEDIUM: 15, LOW: 5 };
const SOURCE_POINTS: Record<LeadSource, number> = { REFERRAL: 20, WEBSITE: 15, SOCIAL_MEDIA: 10, OTHER: 5 };
const STATUS_POINTS: Partial<Record<LeadStatus, number>> = { CONTACTED: 5, QUALIFIED: 10 };
const RECENT_ACTIVITY_DAYS = 14;

export function computeLeadScore(input: LeadScoreInput): LeadScoreResult {
  if (input.status === LeadStatus.LOST) {
    return { score: 0, likelihood: 'low', factors: [{ label: 'Lead is marked as lost', points: 0 }] };
  }
  if (input.status === LeadStatus.CONVERTED) {
    return { score: 100, likelihood: 'high', factors: [{ label: 'Lead has already converted', points: 100 }] };
  }

  const factors: { label: string; points: number }[] = [];
  const add = (label: string, points: number) => {
    if (points > 0) factors.push({ label, points });
  };

  add(`Priority is ${input.priority.toLowerCase()}`, PRIORITY_POINTS[input.priority]);
  add(`Source is ${input.source.toLowerCase().replace('_', ' ')}`, SOURCE_POINTS[input.source]);
  add('Has an email address', input.hasEmail ? 5 : 0);
  add('Has a phone number', input.hasPhone ? 5 : 0);
  add('Linked to a company', input.hasCompany ? 5 : 0);
  add(
    `${input.activityCount} logged interaction(s) (max 5 counted)`,
    Math.min(input.activityCount, 5) * 4,
  );
  add('Has an open deal', input.openDealCount > 0 ? 10 : 0);
  add(`Status is ${input.status.toLowerCase()}`, STATUS_POINTS[input.status] ?? 0);

  if (input.lastActivityAt) {
    const ageDays = (input.now.getTime() - input.lastActivityAt.getTime()) / (24 * 60 * 60 * 1000);
    add(`Interaction within the last ${RECENT_ACTIVITY_DAYS} days`, ageDays <= RECENT_ACTIVITY_DAYS ? 5 : 0);
  }

  const raw = factors.reduce((sum, f) => sum + f.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  const likelihood: Likelihood = score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';
  return { score, likelihood, factors };
}
