import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { buildOrderBy, paginate, toSkipTake } from '../common/utils/pagination';
import { CreateContactDto, ListContactsQueryDto, UpdateContactDto } from './dto/contact.dto';

const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListContactsQueryDto) {
    const where: Prisma.ContactWhereInput = {};
    if (query.companyId) where.companyId = query.companyId;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.contact.findMany({
        where,
        orderBy: buildOrderBy(query.sortBy, query.sortOrder as 'asc' | 'desc', SORTABLE, 'name'),
        include: { company: { select: { id: true, name: true } } },
        ...toSkipTake(query),
      }),
      this.prisma.contact.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(id: string) {
    const contact = await this.prisma.contact.findUnique({
      where: { id },
      include: {
        company: true,
        leads: { select: { id: true, name: true, status: true }, where: { archivedAt: null } },
        deals: { select: { id: true, title: true, value: true, stage: true }, where: { archivedAt: null } },
      },
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  async create(dto: CreateContactDto) {
    await this.assertCompanyExists(dto.companyId);
    return this.prisma.contact.create({ data: dto, include: { company: true } });
  }

  async update(id: string, dto: UpdateContactDto) {
    await this.assertContactExists(id);
    await this.assertCompanyExists(dto.companyId);
    return this.prisma.contact.update({ where: { id }, data: dto, include: { company: true } });
  }

  private async assertCompanyExists(companyId?: string | null) {
    if (!companyId) return;
    const exists = await this.prisma.company.count({ where: { id: companyId } });
    if (!exists) throw new BadRequestException('companyId does not reference an existing company');
  }

  private async assertContactExists(id: string) {
    const exists = await this.prisma.contact.count({ where: { id } });
    if (!exists) throw new NotFoundException('Contact not found');
  }
}
