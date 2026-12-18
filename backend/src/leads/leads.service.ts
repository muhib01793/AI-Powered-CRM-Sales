import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { LeadStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { isAdmin, ownerScope } from '../common/auth/ownership';
import { buildOrderBy, paginate, toSkipTake } from '../common/utils/pagination';
import { AutomationService } from '../automation/automation.service';
import { computeLeadScore } from './lead-scoring';
import { CreateLeadDto, ListLeadsQueryDto, UpdateLeadDto } from './dto/lead.dto';

const SORTABLE = ['createdAt', 'updatedAt', 'name', 'status', 'priority'] as const;

@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly automation: AutomationService,
  ) {}

  async list(query: ListLeadsQueryDto, user: AuthenticatedUser) {
    // A rep asking for another rep's leads gets an empty page, not someone else's data.
    if (query.ownerId && !isAdmin(user) && query.ownerId !== user.id) {
      return paginate([], 0, query.page, query.pageSize);
    }

    const where: Prisma.LeadWhereInput = {
      ...ownerScope(user),
      archivedAt: query.archived ? { not: null } : null,
    };
    if (query.ownerId && isAdmin(user)) where.ownerId = query.ownerId;
    if (query.status) where.status = query.status;
    if (query.source) where.source = query.source;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        orderBy: buildOrderBy(query.sortBy, query.sortOrder as 'asc' | 'desc', SORTABLE, 'createdAt'),
        include: {
          owner: { select: { id: true, name: true } },
          company: { select: { id: true, name: true } },
        },
        ...toSkipTake(query),
      }),
      this.prisma.lead.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async create(dto: CreateLeadDto, user: AuthenticatedUser) {
    if (dto.ownerId !== undefined && !isAdmin(user)) {
      throw new ForbiddenException('Only admins can assign leads to another user');
    }
    const ownerId = dto.ownerId ?? user.id;
    await this.assertActiveUser(ownerId);
    await this.assertOptionalLinks(dto.companyId, dto.contactId);

    return this.prisma.lead.create({
      data: {
        name: dto.name.trim(),
        email: dto.email?.toLowerCase() ?? null,
        phone: dto.phone ?? null,
        source: dto.source,
        status: dto.status ?? LeadStatus.NEW,
        priority: dto.priority,
        notes: dto.notes ?? null,
        companyId: dto.companyId ?? null,
        contactId: dto.contactId ?? null,
        ownerId,
      },
      include: { owner: { select: { id: true, name: true } } },
    });
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, ...ownerScope(user) },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        company: true,
        contact: true,
        deals: {
          where: { archivedAt: null },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, title: true, value: true, stage: true, expectedCloseDate: true },
        },
        tasks: {
          where: { status: 'PENDING' },
          orderBy: { dueDate: 'asc' },
          select: { id: true, title: true, dueDate: true, status: true, assigneeId: true },
        },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: { author: { select: { id: true, name: true } } },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  async update(id: string, dto: UpdateLeadDto, user: AuthenticatedUser) {
    const current = await this.findAccessibleOrThrow(id, user);

    if (dto.ownerId !== undefined && !isAdmin(user)) {
      throw new ForbiddenException('Only admins can reassign leads');
    }
    if (dto.ownerId !== undefined) await this.assertActiveUser(dto.ownerId);
    await this.assertOptionalLinks(dto.companyId, dto.contactId);

    const data: Prisma.LeadUncheckedUpdateInput = {
      name: dto.name?.trim(),
      email: dto.email === undefined ? undefined : (dto.email?.toLowerCase() ?? null),
      phone: dto.phone,
      source: dto.source,
      status: dto.status,
      priority: dto.priority,
      notes: dto.notes,
      companyId: dto.companyId,
      contactId: dto.contactId,
      ownerId: dto.ownerId,
    };

    const updated = await this.prisma.lead.update({
      where: { id: current.id },
      data,
      include: { owner: { select: { id: true, name: true } } },
    });

    // Automation runs after the lead is saved. A failed automation is logged
    // and does not undo the status change the user made.
    const becameQualified =
      dto.status === LeadStatus.QUALIFIED && current.status !== LeadStatus.QUALIFIED;
    if (becameQualified) {
      try {
        await this.automation.onLeadQualified(updated);
      } catch (error) {
        this.logger.error(`Lead qualification automation failed for ${updated.id}`, (error as Error).stack);
      }
    }

    return updated;
  }

  async archive(id: string, user: AuthenticatedUser) {
    const lead = await this.findAccessibleOrThrow(id, user);
    return this.prisma.lead.update({
      where: { id: lead.id },
      data: { archivedAt: new Date() },
      select: { id: true, archivedAt: true },
    });
  }

  async restore(id: string, user: AuthenticatedUser) {
    const lead = await this.findAccessibleOrThrow(id, user);
    return this.prisma.lead.update({
      where: { id: lead.id },
      data: { archivedAt: null },
      select: { id: true, archivedAt: true },
    });
  }

  /** Explainable score built only from stored CRM data. */
  async score(id: string, user: AuthenticatedUser) {
    const lead = await this.prisma.lead.findFirst({ where: { id, ...ownerScope(user) } });
    if (!lead) throw new NotFoundException('Lead not found');
    const [activityCount, openDealCount, lastActivity] = await this.prisma.$transaction([
      this.prisma.activity.count({ where: { leadId: lead.id } }),
      this.prisma.deal.count({
        where: { leadId: lead.id, archivedAt: null, stage: { notIn: ['WON', 'LOST'] } },
      }),
      this.prisma.activity.findFirst({
        where: { leadId: lead.id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    return computeLeadScore({
      status: lead.status,
      priority: lead.priority,
      source: lead.source,
      hasEmail: Boolean(lead.email),
      hasPhone: Boolean(lead.phone),
      hasCompany: Boolean(lead.companyId),
      activityCount,
      openDealCount,
      lastActivityAt: lastActivity?.createdAt ?? null,
      now: new Date(),
    });
  }

  /** Loads a lead only if the caller may see it; otherwise 404. */
  async findAccessibleOrThrow(id: string, user: AuthenticatedUser) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, ...ownerScope(user) },
      select: { id: true, status: true, ownerId: true, name: true },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  private async assertActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } });
    if (!user || !user.isActive) throw new BadRequestException('ownerId must reference an active user');
  }

  private async assertOptionalLinks(companyId?: string, contactId?: string) {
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
