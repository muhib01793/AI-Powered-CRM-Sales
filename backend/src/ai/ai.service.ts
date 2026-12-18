import {
  BadGatewayException,
  GatewayTimeoutException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../common/auth/auth.types';
import { ownerScope } from '../common/auth/ownership';
import { AI_PROVIDER, AiProvider, AiProviderError } from './ai.provider';
import {
  AI_EMAIL_SYSTEM_PROMPT,
  AI_SUMMARY_SYSTEM_PROMPT,
  buildLeadContext,
  LeadForAi,
} from './ai-context';
import { DraftEmailDto } from './dto/ai.dto';

export const MAX_SUMMARY_CHARS = 4000;
export const MAX_SUBJECT_CHARS = 150;
export const MAX_BODY_CHARS = 4000;

export interface AiResult {
  source: 'openai' | 'fallback';
  model: string | null;
  generatedAt: string;
}

export interface SummaryResult extends AiResult {
  content: string;
}

export interface EmailDraftResult extends AiResult {
  subject: string;
  body: string;
}

/**
 * AI features. Outputs are suggestions only: nothing here writes to CRM
 * records, and emails are never sent. The caller decides what to do with them.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
  ) {}

  status() {
    return { configured: this.provider.isConfigured(), provider: this.provider.name, model: this.provider.model };
  }

  async summarizeLead(leadId: string, user: AuthenticatedUser): Promise<SummaryResult> {
    const lead = await this.loadLeadForAi(leadId, user);

    if (!this.provider.isConfigured()) {
      return { ...this.meta('fallback', null), content: fallbackSummary(lead) };
    }

    const text = await this.call(() =>
      this.provider.complete({
        system: AI_SUMMARY_SYSTEM_PROMPT,
        user: buildLeadContext(lead),
        maxTokens: 500,
      }),
    );
    const content = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (!content) throw new BadGatewayException('The AI provider returned an empty summary');
    return { ...this.meta('openai', this.provider.model), content };
  }

  async draftEmail(leadId: string, dto: DraftEmailDto, user: AuthenticatedUser): Promise<EmailDraftResult> {
    const lead = await this.loadLeadForAi(leadId, user);

    if (!this.provider.isConfigured()) {
      return { ...this.meta('fallback', null), ...fallbackEmail(lead, user.name) };
    }

    const instructions = [
      dto.purpose ? `Purpose of the email: ${dto.purpose}` : 'Purpose of the email: follow up on the lead.',
      `Tone: ${dto.tone ?? 'friendly'}.`,
      `Sender name: ${user.name}.`,
    ].join('\n');

    const raw = await this.call(() =>
      this.provider.complete({
        system: AI_EMAIL_SYSTEM_PROMPT,
        user: `${instructions}\n\n${buildLeadContext(lead)}`,
        expectJson: true,
        maxTokens: 700,
      }),
    );
    const parsed = parseEmailJson(raw);
    if (!parsed) throw new BadGatewayException('The AI provider returned an invalid email draft');

    return { ...this.meta('openai', this.provider.model), ...parsed };
  }

  /** Runs a provider call and maps provider failures to HTTP errors. */
  private async call(fn: () => Promise<string>): Promise<string> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof AiProviderError) {
        this.logger.warn(`AI provider ${error.kind}: ${error.message}`);
        if (error.kind === 'timeout') {
          throw new GatewayTimeoutException('The AI provider timed out. Please try again.');
        }
        if (error.kind === 'invalid') {
          throw new BadGatewayException('The AI provider returned an empty or invalid response. Please try again.');
        }
        throw new BadGatewayException('The AI provider returned an error. Please try again.');
      }
      throw error;
    }
  }

  private async loadLeadForAi(leadId: string, user: AuthenticatedUser): Promise<LeadForAi> {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, archivedAt: null, ...ownerScope(user) },
      include: {
        company: { select: { name: true, industry: true } },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { type: true, body: true, createdAt: true },
        },
        deals: {
          where: { archivedAt: null },
          orderBy: { updatedAt: 'desc' },
          take: 5,
          select: { title: true, stage: true, value: true, expectedCloseDate: true },
        },
        tasks: {
          where: { status: 'PENDING' },
          orderBy: { dueDate: 'asc' },
          take: 3,
          select: { title: true, dueDate: true },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');

    return {
      name: lead.name,
      status: lead.status,
      priority: lead.priority,
      source: lead.source,
      notes: lead.notes,
      hasEmail: Boolean(lead.email),
      hasPhone: Boolean(lead.phone),
      company: lead.company,
      activities: lead.activities,
      deals: lead.deals,
      tasks: lead.tasks,
    };
  }

  private meta(source: 'openai' | 'fallback', model: string | null) {
    return { source, model, generatedAt: new Date().toISOString() } satisfies AiResult;
  }
}

/** Deterministic summary built only from stored fields. Used when no AI key is configured. */
export function fallbackSummary(lead: LeadForAi): string {
  const facts: string[] = [
    `${lead.name} is a ${lead.priority.toLowerCase()}-priority lead with status ${lead.status.toLowerCase()}, from source ${lead.source.toLowerCase().replace('_', ' ')}.`,
  ];
  if (lead.company) facts.push(`Company: ${lead.company.name}.`);
  if (lead.deals.length) {
    facts.push(`Deals: ${lead.deals.map((d) => `${d.title} (${d.stage.toLowerCase().replace(/_/g, ' ')})`).join('; ')}.`);
  }
  const last = lead.activities[0];
  facts.push(
    last
      ? `${lead.activities.length} recent interaction(s); latest ${last.type.toLowerCase()} on ${last.createdAt.toISOString().slice(0, 10)}.`
      : 'No interactions have been logged yet.',
  );
  if (lead.tasks.length) facts.push(`${lead.tasks.length} pending task(s), next due ${lead.tasks[0].dueDate.toISOString().slice(0, 10)}.`);

  const followUps: string[] = [];
  if (!last) followUps.push('Log the first contact attempt.');
  if (!lead.hasEmail && !lead.hasPhone) followUps.push('No email or phone is on file; add a way to reach this lead.');
  if (!lead.tasks.length && lead.status !== 'CONVERTED' && lead.status !== 'LOST') {
    followUps.push('Schedule a follow-up task.');
  }
  if (!followUps.length) followUps.push('Review the open deals and confirm the next step.');

  return [
    'AI provider not configured. This summary was generated from stored CRM fields only.',
    '',
    'Overview',
    facts.join(' '),
    '',
    'Suggested follow-ups',
    ...followUps.map((f) => `- ${f}`),
  ].join('\n');
}

/** Template email used when no AI key is configured. Placeholders are left for the user to fill. */
export function fallbackEmail(lead: LeadForAi, senderName: string): { subject: string; body: string } {
  const topic = lead.company?.name ?? lead.name;
  const firstName = lead.name.split(' ')[0];
  return {
    subject: truncate(`Following up: ${topic}`, MAX_SUBJECT_CHARS),
    body: [
      `Hi ${firstName},`,
      '',
      `I wanted to follow up on our recent conversation about [topic].`,
      `[Add one specific next step, such as a call or a proposal review, and a suggested date.]`,
      '',
      'Please let me know what works best for you.',
      '',
      'Best regards,',
      senderName,
      '',
      '(Template generated without an AI provider. Review and edit before sending.)',
    ].join('\n'),
  };
}

/** Validates the provider's JSON. Returns null for anything that is not usable. */
export function parseEmailJson(raw: string): { subject: string; body: string } | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { subject, body } = data as Record<string, unknown>;
  if (typeof subject !== 'string' || typeof body !== 'string') return null;
  const cleanSubject = subject.trim();
  const cleanBody = body.trim();
  if (!cleanSubject || !cleanBody) return null;
  return {
    subject: truncate(cleanSubject, MAX_SUBJECT_CHARS),
    body: truncate(cleanBody, MAX_BODY_CHARS),
  };
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
