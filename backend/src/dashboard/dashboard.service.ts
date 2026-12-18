import { BadRequestException, Injectable } from '@nestjs/common';
import { DealStage, LeadStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { assigneeScope, isAdmin, ownerScope } from '../common/auth/ownership';
import { OPEN_STAGES } from '../deals/deal-stage.rules';
import { DashboardQueryDto } from './dto/dashboard-query.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 30;

export interface DateRange {
  from: Date;
  to: Date;
}

/**
 * Resolves the reporting window. Defaults to the last 30 days.
 * Every metric in the dashboard is computed from persisted records using this window.
 */
export function resolveRange(query: DashboardQueryDto, now: Date = new Date()): DateRange {
  const to = query.to ? endOfDay(new Date(query.to)) : now;
  const from = query.from ? startOfDay(new Date(query.from)) : new Date(to.getTime() - DEFAULT_RANGE_DAYS * DAY_MS);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new BadRequestException('from and to must be valid dates');
  }
  if (from > to) throw new BadRequestException('from must be on or before to');
  return { from, to };
}

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setUTCHours(23, 59, 59, 999);
  return copy;
}

const ALL_STATUSES: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.QUALIFIED,
  LeadStatus.CONVERTED,
  LeadStatus.LOST,
];

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(query: DashboardQueryDto, user: AuthenticatedUser) {
    const now = new Date();
    const range = resolveRange(query, now);
    const leadScope: Prisma.LeadWhereInput = { ...ownerScope(user), archivedAt: null };
    const dealScope: Prisma.DealWhereInput = { ...ownerScope(user), archivedAt: null };
    const taskScope: Prisma.TaskWhereInput = { ...assigneeScope(user) };

    const [
      totalLeads,
      statusGroups,
      openDeals,
      openValue,
      wonDeals,
      wonValue,
      pendingTasks,
      overdueTasks,
      upcomingTasks,
      recentLeads,
      recentActivities,
      representatives,
    ] = await Promise.all([
      this.prisma.lead.count({ where: leadScope }),
      this.prisma.lead.groupBy({ by: ['status'], where: leadScope, _count: { _all: true } }),
      this.prisma.deal.count({ where: { ...dealScope, stage: { in: [...OPEN_STAGES] } } }),
      this.prisma.deal.aggregate({
        where: { ...dealScope, stage: { in: [...OPEN_STAGES] } },
        _sum: { value: true },
      }),
      this.prisma.deal.count({
        where: { ...dealScope, stage: DealStage.WON, closedAt: { gte: range.from, lte: range.to } },
      }),
      this.prisma.deal.aggregate({
        where: { ...dealScope, stage: DealStage.WON, closedAt: { gte: range.from, lte: range.to } },
        _sum: { value: true },
      }),
      this.prisma.task.count({ where: { ...taskScope, status: 'PENDING' } }),
      this.prisma.task.count({ where: { ...taskScope, status: 'PENDING', dueDate: { lt: now } } }),
      this.prisma.task.findMany({
        where: { ...taskScope, status: 'PENDING', dueDate: { gte: now } },
        orderBy: { dueDate: 'asc' },
        take: 5,
        select: { id: true, title: true, dueDate: true, lead: { select: { id: true, name: true } } },
      }),
      this.prisma.lead.findMany({
        where: leadScope,
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, name: true, status: true, source: true, createdAt: true },
      }),
      this.prisma.activity.findMany({
        where: isAdmin(user) ? {} : { OR: [{ lead: { ownerId: user.id } }, { deal: { ownerId: user.id } }] },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          type: true,
          body: true,
          createdAt: true,
          author: { select: { id: true, name: true } },
          lead: { select: { id: true, name: true } },
        },
      }),
      this.prisma.user.findMany({
        where: isAdmin(user) ? { isActive: true } : { id: user.id },
        select: { id: true, name: true, role: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const byStatus = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
    for (const group of statusGroups) byStatus[group.status] = group._count._all;

    const representativeRows = await Promise.all(
      representatives.map(async (rep) => {
        const [leads, deals, won, overdue] = await Promise.all([
          this.prisma.lead.count({ where: { ownerId: rep.id, archivedAt: null } }),
          this.prisma.deal.count({ where: { ownerId: rep.id, archivedAt: null, stage: { in: [...OPEN_STAGES] } } }),
          this.prisma.deal.aggregate({
            where: { ownerId: rep.id, archivedAt: null, stage: DealStage.WON, closedAt: { gte: range.from, lte: range.to } },
            _sum: { value: true },
          }),
          this.prisma.task.count({ where: { assigneeId: rep.id, status: 'PENDING', dueDate: { lt: now } } }),
        ]);
        return {
          userId: rep.id,
          name: rep.name,
          role: rep.role,
          leads,
          openDeals: deals,
          wonValue: toNumber(won._sum.value),
          overdueTasks: overdue,
        };
      }),
    );

    return {
      range: { from: range.from.toISOString(), to: range.to.toISOString() },
      leads: { total: totalLeads, byStatus },
      pipeline: {
        openDeals,
        openValue: toNumber(openValue._sum.value),
        wonDeals,
        wonValue: toNumber(wonValue._sum.value),
      },
      tasks: { pending: pendingTasks, overdue: overdueTasks, upcoming: upcomingTasks },
      representatives: representativeRows,
      recentLeads,
      recentActivities,
    };
  }
}

function toNumber(value: Prisma.Decimal | null | undefined): number {
  return value == null ? 0 : Number(value);
}
