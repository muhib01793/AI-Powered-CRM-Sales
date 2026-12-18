import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { paginate, toSkipTake, buildOrderBy } from '../common/utils/pagination';
import { CreateCompanyDto, ListCompaniesQueryDto, UpdateCompanyDto } from './dto/company.dto';

const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListCompaniesQueryDto) {
    const where: Prisma.CompanyWhereInput = query.q
      ? { OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { industry: { contains: query.q, mode: 'insensitive' } }] }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        orderBy: buildOrderBy(query.sortBy, query.sortOrder as 'asc' | 'desc', SORTABLE, 'name'),
        include: { _count: { select: { contacts: true, leads: true, deals: true } } },
        ...toSkipTake(query),
      }),
      this.prisma.company.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(id: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: {
        contacts: { orderBy: { name: 'asc' } },
        leads: { select: { id: true, name: true, status: true, archivedAt: true }, where: { archivedAt: null } },
        deals: { select: { id: true, title: true, value: true, stage: true }, where: { archivedAt: null } },
      },
    });
    if (!company) throw new NotFoundException('Company not found');
    return company;
  }

  create(dto: CreateCompanyDto) {
    return this.prisma.company.create({ data: { ...dto, website: dto.website || null } });
  }

  async update(id: string, dto: UpdateCompanyDto) {
    await this.ensureExists(id);
    return this.prisma.company.update({ where: { id }, data: dto });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.company.count({ where: { id } });
    if (!exists) throw new NotFoundException('Company not found');
  }
}
