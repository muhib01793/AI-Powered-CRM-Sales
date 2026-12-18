import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { assigneeScope, isAdmin, ownerScope } from '../common/auth/ownership';
import { paginate, toSkipTake } from '../common/utils/pagination';
import { CreateTaskDto, ListTasksQueryDto, UpdateTaskDto } from './dto/task.dto';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListTasksQueryDto, user: AuthenticatedUser) {
    if (query.assigneeId && !isAdmin(user) && query.assigneeId !== user.id) {
      return paginate([], 0, query.page, query.pageSize);
    }
    const now = new Date();
    const where: Prisma.TaskWhereInput = { ...assigneeScope(user) };
    if (query.assigneeId && isAdmin(user)) where.assigneeId = query.assigneeId;
    if (query.status) where.status = query.status;
    if (query.view === 'overdue') {
      where.status = TaskStatus.PENDING;
      where.dueDate = { lt: now };
    } else if (query.view === 'upcoming') {
      where.status = TaskStatus.PENDING;
      where.dueDate = { gte: now };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        orderBy: { dueDate: 'asc' },
        include: {
          assignee: { select: { id: true, name: true } },
          lead: { select: { id: true, name: true } },
          deal: { select: { id: true, title: true } },
          contact: { select: { id: true, name: true } },
        },
        ...toSkipTake(query),
      }),
      this.prisma.task.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async create(dto: CreateTaskDto, user: AuthenticatedUser) {
    const assigneeId = dto.assigneeId ?? user.id;
    if (assigneeId !== user.id && !isAdmin(user)) {
      throw new ForbiddenException('Sales reps can only create tasks assigned to themselves');
    }
    await this.assertActiveUser(assigneeId);
    await this.assertLinksAccessible(dto, user);

    return this.prisma.task.create({
      data: {
        title: dto.title.trim(),
        description: dto.description ?? null,
        dueDate: new Date(dto.dueDate),
        assigneeId,
        leadId: dto.leadId ?? null,
        dealId: dto.dealId ?? null,
        contactId: dto.contactId ?? null,
      },
    });
  }

  async update(id: string, dto: UpdateTaskDto, user: AuthenticatedUser) {
    const task = await this.prisma.task.findFirst({ where: { id, ...assigneeScope(user) } });
    if (!task) throw new NotFoundException('Task not found');

    if (dto.assigneeId !== undefined && !isAdmin(user)) {
      throw new ForbiddenException('Only admins can reassign tasks');
    }
    if (dto.assigneeId !== undefined) await this.assertActiveUser(dto.assigneeId);

    const nextStatus = dto.status;
    const completedAt =
      nextStatus === undefined
        ? undefined
        : nextStatus === TaskStatus.COMPLETED
          ? (task.completedAt ?? new Date())
          : null;

    return this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        description: dto.description,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        assigneeId: dto.assigneeId,
        status: nextStatus,
        completedAt,
      },
    });
  }

  private async assertActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } });
    if (!user || !user.isActive) throw new BadRequestException('assigneeId must reference an active user');
  }

  /** Linked records must exist and be visible to the caller. */
  private async assertLinksAccessible(dto: CreateTaskDto, user: AuthenticatedUser) {
    if (dto.leadId) {
      const lead = await this.prisma.lead.findFirst({ where: { id: dto.leadId, ...ownerScope(user) }, select: { id: true } });
      if (!lead) throw new BadRequestException('leadId does not reference an accessible lead');
    }
    if (dto.dealId) {
      const deal = await this.prisma.deal.findFirst({ where: { id: dto.dealId, ...ownerScope(user) }, select: { id: true } });
      if (!deal) throw new BadRequestException('dealId does not reference an accessible deal');
    }
    if (dto.contactId) {
      const contact = await this.prisma.contact.count({ where: { id: dto.contactId } });
      if (!contact) throw new BadRequestException('contactId does not reference an existing contact');
    }
  }
}
