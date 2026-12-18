import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const RULE_LEAD_QUALIFIED_FOLLOW_UP = 'lead-qualified-follow-up';
const FOLLOW_UP_DELAY_DAYS = 2;

export type AutomationOutcome =
  | { status: 'created'; taskId: string }
  | { status: 'skipped'; reason: 'already-processed' };

/**
 * Rule-based automation engine.
 *
 * Rule: "When a lead becomes Qualified, create a follow-up task for its owner."
 *
 * Duplicate prevention: the rule writes an AutomationEvent row keyed by
 * `<rule>:<leadId>` in the SAME transaction as the task and notification.
 * The key is unique, so a second attempt for the same event fails on insert,
 * the transaction rolls back, and nothing is created twice. This holds even
 * when two requests race, because the database arbitrates the unique key.
 *
 * The event identity is the lead, so a lead that is re-qualified after being
 * moved back to Contacted does not get a second task.
 */
@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onLeadQualified(lead: { id: string; name: string; ownerId: string }): Promise<AutomationOutcome> {
    const key = `${RULE_LEAD_QUALIFIED_FOLLOW_UP}:${lead.id}`;
    try {
      const task = await this.prisma.$transaction(async (tx) => {
        await tx.automationEvent.create({ data: { key, rule: RULE_LEAD_QUALIFIED_FOLLOW_UP } });

        const dueDate = new Date(Date.now() + FOLLOW_UP_DELAY_DAYS * 24 * 60 * 60 * 1000);
        const created = await tx.task.create({
          data: {
            title: `Follow up with ${lead.name}`,
            description: 'Created automatically because this lead was marked Qualified.',
            dueDate,
            assigneeId: lead.ownerId,
            leadId: lead.id,
          },
        });

        await tx.notification.create({
          data: {
            userId: lead.ownerId,
            title: 'New follow-up task',
            message: `A follow-up task was created for qualified lead "${lead.name}".`,
            leadId: lead.id,
            taskId: created.id,
          },
        });

        return created;
      });
      return { status: 'created', taskId: task.id };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        this.logger.debug(`Automation ${key} already processed; skipping`);
        return { status: 'skipped', reason: 'already-processed' };
      }
      throw error;
    }
  }
}
