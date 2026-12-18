import { Prisma } from '@prisma/client';
import { AutomationService, RULE_LEAD_QUALIFIED_FOLLOW_UP } from './automation.service';

/**
 * In-memory stand-in for the parts of PrismaService the rule touches.
 * $transaction rolls back its writes when the callback throws, the same
 * as the real database.
 */
class FakePrisma {
  events = new Map<string, { key: string; rule: string }>();
  tasks: { id: string; title: string; assigneeId: string; leadId: string }[] = [];
  notifications: { userId: string; taskId: string }[] = [];
  private seq = 0;

  private snapshot() {
    return {
      events: new Map(this.events),
      tasks: [...this.tasks],
      notifications: [...this.notifications],
    };
  }

  private restore(s: ReturnType<FakePrisma['snapshot']>) {
    this.events = s.events;
    this.tasks = s.tasks;
    this.notifications = s.notifications;
  }

  // Transactions run one at a time, as unique-key arbitration does in PostgreSQL.
  private queue: Promise<unknown> = Promise.resolve();

  $transaction = <T>(fn: (tx: this) => Promise<T>): Promise<T> => {
    const run = async (): Promise<T> => {
      const before = this.snapshot();
      try {
        return await fn(this);
      } catch (error) {
        this.restore(before);
        throw error;
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  };

  automationEvent = {
    create: async ({ data }: { data: { key: string; rule: string } }) => {
      if (this.events.has(data.key)) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        });
      }
      this.events.set(data.key, data);
      return data;
    },
  };

  task = {
    create: async ({ data }: { data: { title: string; assigneeId: string; leadId: string } }) => {
      const task = { id: `task_${++this.seq}`, ...data };
      this.tasks.push(task);
      return task;
    },
  };

  notification = {
    create: async ({ data }: { data: { userId: string; taskId: string } }) => {
      this.notifications.push({ userId: data.userId, taskId: data.taskId });
      return data;
    },
  };
}

describe('AutomationService: lead qualified follow-up rule', () => {
  const lead = { id: 'lead_1', name: 'Maya Patel', ownerId: 'rep_1' };

  it('creates one follow-up task and one notification for the owner', async () => {
    const prisma = new FakePrisma();
    const service = new AutomationService(prisma as never);

    const outcome = await service.onLeadQualified(lead);

    expect(outcome.status).toBe('created');
    expect(prisma.tasks).toHaveLength(1);
    expect(prisma.tasks[0]).toMatchObject({ assigneeId: 'rep_1', leadId: 'lead_1' });
    expect(prisma.notifications).toEqual([{ userId: 'rep_1', taskId: prisma.tasks[0].id }]);
  });

  it('does not create a second task when the same event is processed again', async () => {
    const prisma = new FakePrisma();
    const service = new AutomationService(prisma as never);

    await service.onLeadQualified(lead);
    const second = await service.onLeadQualified(lead);

    expect(second).toEqual({ status: 'skipped', reason: 'already-processed' });
    expect(prisma.tasks).toHaveLength(1);
    expect(prisma.notifications).toHaveLength(1);
    expect(prisma.events.has(`${RULE_LEAD_QUALIFIED_FOLLOW_UP}:lead_1`)).toBe(true);
  });

  it('treats concurrent duplicates the same way (one wins, the rest skip)', async () => {
    const prisma = new FakePrisma();
    const service = new AutomationService(prisma as never);

    const outcomes = await Promise.all([
      service.onLeadQualified(lead),
      service.onLeadQualified(lead),
      service.onLeadQualified(lead),
    ]);

    expect(outcomes.filter((o) => o.status === 'created')).toHaveLength(1);
    expect(prisma.tasks).toHaveLength(1);
  });

  it('rethrows unexpected database errors instead of hiding them', async () => {
    const prisma = new FakePrisma();
    prisma.task.create = async () => {
      throw new Error('connection lost');
    };
    const service = new AutomationService(prisma as never);

    await expect(service.onLeadQualified(lead)).rejects.toThrow('connection lost');
    // The event row was rolled back, so a later retry can still run the rule.
    expect(prisma.events.size).toBe(0);
  });
});
