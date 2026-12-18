import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { ownerScope } from '../common/auth/ownership';
import { CreateActivityDto, ListActivitiesQueryDto } from './dto/activity.dto';

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateActivityDto, user: AuthenticatedUser) {
    if (!dto.leadId && !dto.dealId) {
      throw new BadRequestException('An activity must be linked to a lead or a deal');
    }
    if (dto.leadId) await this.assertLeadAccessible(dto.leadId, user);
    if (dto.dealId) await this.assertDealAccessible(dto.dealId, user);
    if (dto.contactId) {
      const exists = await this.prisma.contact.count({ where: { id: dto.contactId } });
      if (!exists) throw new BadRequestException('contactId does not reference an existing contact');
    }

    return this.prisma.activity.create({
      data: {
        type: dto.type,
        body: dto.body.trim(),
        leadId: dto.leadId ?? null,
        dealId: dto.dealId ?? null,
        contactId: dto.contactId ?? null,
        authorId: user.id,
      },
      include: { author: { select: { id: true, name: true } } },
    });
  }

  async list(query: ListActivitiesQueryDto, user: AuthenticatedUser) {
    if (query.leadId) await this.assertLeadAccessible(query.leadId, user);
    if (query.dealId) await this.assertDealAccessible(query.dealId, user);
    if (!query.leadId && !query.dealId) {
      throw new BadRequestException('Provide leadId or dealId');
    }
    return this.prisma.activity.findMany({
      where: { leadId: query.leadId, dealId: query.dealId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { author: { select: { id: true, name: true } } },
    });
  }

  private async assertLeadAccessible(leadId: string, user: AuthenticatedUser) {
    const lead = await this.prisma.lead.findFirst({ where: { id: leadId, ...ownerScope(user) }, select: { id: true } });
    if (!lead) throw new BadRequestException('leadId does not reference an accessible lead');
  }

  private async assertDealAccessible(dealId: string, user: AuthenticatedUser) {
    const deal = await this.prisma.deal.findFirst({ where: { id: dealId, ...ownerScope(user) }, select: { id: true } });
    if (!deal) throw new BadRequestException('dealId does not reference an accessible deal');
  }
}
