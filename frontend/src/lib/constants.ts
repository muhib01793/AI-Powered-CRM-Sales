import type { ActivityType, DealStage, LeadPriority, LeadSource, LeadStatus, TaskStatus } from './types';

export const LEAD_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'];
export const LEAD_PRIORITIES: LeadPriority[] = ['LOW', 'MEDIUM', 'HIGH'];
export const LEAD_SOURCES: LeadSource[] = ['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'OTHER'];
export const DEAL_STAGES: DealStage[] = [
  'NEW_OPPORTUNITY',
  'IN_DISCUSSION',
  'PROPOSAL',
  'NEGOTIATION',
  'WON',
  'LOST',
];
export const TASK_STATUSES: TaskStatus[] = ['PENDING', 'COMPLETED', 'CANCELLED'];
export const ACTIVITY_TYPES: ActivityType[] = ['NOTE', 'CALL', 'EMAIL', 'MEETING'];

export const STATUS_STYLES: Record<string, string> = {
  NEW: 'bg-sky-100 text-sky-800',
  CONTACTED: 'bg-amber-100 text-amber-800',
  QUALIFIED: 'bg-violet-100 text-violet-800',
  CONVERTED: 'bg-emerald-100 text-emerald-800',
  LOST: 'bg-slate-200 text-slate-700',
  NEW_OPPORTUNITY: 'bg-sky-100 text-sky-800',
  IN_DISCUSSION: 'bg-amber-100 text-amber-800',
  PROPOSAL: 'bg-violet-100 text-violet-800',
  NEGOTIATION: 'bg-orange-100 text-orange-800',
  WON: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-sky-100 text-sky-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
  LOW: 'bg-slate-100 text-slate-700',
  MEDIUM: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-rose-100 text-rose-800',
};
