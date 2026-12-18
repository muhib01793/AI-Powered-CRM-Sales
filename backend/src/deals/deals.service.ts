import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DealStage, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { isAdmin, ownerScope } from '../common/auth/ownership';
import { buildOrderBy, paginate, toSkipTake } from '../common/utils/pagination';
import { assertStageChange, closedAtFor } from './deal-stage.rules';
import { ChangeStageDto, CreateDealDto, ListDealsQueryDto, UpdateDealDto } from './dto/deal.dto';

const SORTABLE = ['createdAt', 'updatedAt', 'value', 'expectedCloseDate', 'stage', 'title'] as const;

const dealInclude = {
  lead: { select: { id: true, name: true } },
  company: { select: { id: true, name: true } },
  contact: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
} satisfies Prisma.DealInclude;

@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListDealsQueryDto, user: AuthenticatedUser) {
    if (query.ownerId && !isAdmin(user) && query.ownerId !== user.id) {
      return paginate([], 0, query.page, query.pageSize);
    }
    const where: Prisma.DealWhereInput = { ...ownerScope(user), archivedAt: null };
    if (query.ownerId && isAdmin(user)) where.ownerId = query.ownerId;
    if (query.stage) where.stage = query.stage;
    if (query.leadId) where.leadId = query.leadId;
    if (query.q) where.title = { contains: query.q, mode: 'insensitive' };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.deal.findMany({
        where,
        orderBy: buildOrderBy(query.sortBy, query.sortOrder as 'asc' | 'desc', SORTABLE, 'createdAt'),
        include: dealInclude,
        ...toSkipTake(query),
      }),
      this.prisma.deal.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const deal = await this.prisma.deal.findFirst({
      where: { id, ...ownerScope(user) },
      include: {
        ...dealInclude,
        stageHistory: { orderBy: { changedAt: 'asc' } },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: { author: { select: { id: true, name: true } } },
        },
      },
    });
    if (!deal) throw new NotFoundException('Deal not found');
    return deal;
  }

  async create(dto: CreateDealDto, user: AuthenticatedUser) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: dto.leadId, archivedAt: null, ...ownerScope(user) },
      select: { id: true, ownerId: true, companyId: true, contactId: true },
    });
    if (!lead) throw new BadRequestException('leadId does not reference an accessible lead');

    const companyId = dto.companyId ?? lead.companyId ?? null;
    const contactId = dto.contactId ?? lead.contactId ?? null;
    await this.assertOptionalLinks(companyId, contactId);

    const stage = dto.stage ?? DealStage.NEW_OPPORTUNITY;
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const deal = await tx.deal.create({
        data: {
          title: dto.title.trim(),
          value: new Prisma.Decimal(dto.value),
          expectedCloseDate: dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null,
          stage,
          closedAt: closedAtFor(stage, null, now),
          leadId: lead.id,
          companyId,
          contactId,
          ownerId: lead.ownerId,
        },
        include: dealInclude,
      });
      await tx.dealStageHistory.create({
        data: { dealId: deal.id, fromStage: null, toStage: stage, changedById: user.id },
      });
      return deal;
    });
  }

  async update(id: string, dto: UpdateDealDto, user: AuthenticatedUser) {
    await this.findAccessibleOrThrow(id, user);
    if (dto.companyId !== undefined || dto.contactId !== undefined) {
      await this.assertOptionalLinks(dto.companyId, dto.contactId);
    }

    return this.prisma.deal.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        value: dto.value !== undefined ? new Prisma.Decimal(dto.value) : undefined,
        expectedCloseDate:
          dto.expectedCloseDate === undefined ? undefined : dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null,
        companyId: dto.companyId,
        contactId: dto.contactId,
      },
      include: dealInclude,
    });
  }

  /** Changes the stage and writes a history row in the same transaction. */
  async changeStage(id: string, dto: ChangeStageDto, user: AuthenticatedUser) {
    const current = await this.findAccessibleOrThrow(id, user);
    const changed = assertStageChange(current.stage, dto.stage, user.role);
    if (!changed) return this.findOne(id, user);

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.deal.update({
        where: { id: current.id },
        data: {
          stage: dto.stage,
          closedAt: closedAtFor(dto.stage, current.closedAt, now),
        },
        include: dealInclude,
      });
      await tx.dealStageHistory.create({
        data: { dealId: current.id, fromStage: current.stage, toStage: dto.stage, changedById: user.id },
      });
      return updated;
    });
  }

  async archive(id: string, user: AuthenticatedUser) {
    await this.findAccessibleOrThrow(id, user);
    return this.prisma.deal.update({
      where: { id },
      data: { archivedAt: new Date() },
      select: { id: true, archivedAt: true },
    });
  }

  async findAccessibleOrThrow(id: string, user: AuthenticatedUser) {
    const deal = await this.prisma.deal.findFirst({
      where: { id, archivedAt: null, ...ownerScope(user) },
      select: { id: true, stage: true, closedAt: true, ownerId: true },
    });
    if (!deal) throw new NotFoundException('Deal not found');
    return deal;
  }

  private async assertOptionalLinks(companyId?: string | null, contactId?: string | null) {
    if (companyId) {
      const exists = await this.prisma.company.count({ where: { id: companyId } });
      if (!exists) throw new BadRequestException('companyId does not reference an existing company');
    }
    if (contactId) {
      const exists = await this.prisma.contact.count({ where: { id: contactId } });
      if (!exists) throw new BadRequestException('contactId does not reference an existing contact');
    }
  }
}
