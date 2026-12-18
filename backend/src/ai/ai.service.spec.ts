import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { AiService, fallbackEmail, fallbackSummary, parseEmailJson } from './ai.service';
import { AiChatRequest, AiProvider, AiProviderError } from './ai.provider';
import { buildLeadContext, LeadForAi } from './ai-context';

const user = { id: 'rep_1', email: 'alex@example.com', name: 'Alex Rep', role: 'SALES_REP' as const };

const lead: LeadForAi = {
  name: 'Maya Patel',
  status: 'QUALIFIED',
  priority: 'HIGH',
  source: 'REFERRAL',
  notes: 'Runs three warehouses. Wants a demo.',
  hasEmail: true,
  hasPhone: false,
  company: { name: 'Northwind Logistics', industry: 'Logistics' },
  activities: [{ type: 'CALL', body: 'Discovery call.', createdAt: new Date('2026-12-01T00:00:00Z') }],
  deals: [{ title: 'Route licence', stage: 'PROPOSAL', value: { toString: () => '48000.00' }, expectedCloseDate: null }],
  tasks: [{ title: 'Send invite', dueDate: new Date('2026-12-20T00:00:00Z') }],
};

/** Prisma stub that returns one accessible lead. */
function prismaWithLead(record: LeadForAi | null = lead) {
  return {
    lead: {
      findFirst: jest.fn(async () =>
        record
          ? {
              ...record,
              email: record.hasEmail ? 'maya@example.test' : null,
              phone: null,
              activities: record.activities,
              deals: record.deals,
              tasks: record.tasks,
              company: record.company,
            }
          : null,
      ),
    },
  };
}

function providerWith(impl: (req: AiChatRequest) => Promise<string>, configured = true): AiProvider {
  return {
    name: 'fake',
    model: 'fake-model',
    isConfigured: () => configured,
    complete: jest.fn(impl),
  };
}

describe('buildLeadContext (data minimisation)', () => {
  it('never includes email addresses or phone numbers, only whether they exist', () => {
    const text = buildLeadContext(lead);
    expect(text).not.toContain('@');
    expect(text).toContain('email yes, phone no');
  });

  it('truncates very long notes', () => {
    const text = buildLeadContext({ ...lead, notes: 'x'.repeat(5000) });
    expect(text.length).toBeLessThan(2500);
    expect(text).toContain('…');
  });
});

describe('parseEmailJson', () => {
  it('accepts a valid subject and body', () => {
    expect(parseEmailJson('{"subject":"Hi","body":"Hello there"}')).toEqual({ subject: 'Hi', body: 'Hello there' });
  });

  it('rejects empty, non-JSON and wrongly shaped responses', () => {
    expect(parseEmailJson('not json')).toBeNull();
    expect(parseEmailJson('{"subject":"","body":"x"}')).toBeNull();
    expect(parseEmailJson('{"subject":"x"}')).toBeNull();
    expect(parseEmailJson('["array"]')).toBeNull();
  });
});

describe('AiService', () => {
  it('returns a clearly labelled fallback summary when no key is configured', async () => {
    const provider = providerWith(async () => 'should not be called', false);
    const service = new AiService(prismaWithLead() as never, provider);

    const result = await service.summarizeLead('lead_1', user);

    expect(result.source).toBe('fallback');
    expect(result.content).toContain('stored CRM fields only');
    expect(provider.complete).not.toHaveBeenCalled();
  });

  it('calls the provider with minimised context and returns its summary', async () => {
    const provider = providerWith(async () => 'Overview: a qualified lead.');
    const service = new AiService(prismaWithLead() as never, provider);

    const result = await service.summarizeLead('lead_1', user);

    expect(result).toMatchObject({ source: 'openai', model: 'fake-model', content: 'Overview: a qualified lead.' });
    const sent = (provider.complete as jest.Mock).mock.calls[0][0] as AiChatRequest;
    expect(sent.user).not.toContain('maya@example.test');
  });

  it('maps a provider timeout to 504', async () => {
    const provider = providerWith(async () => {
      throw new AiProviderError('timeout', 'slow');
    });
    const service = new AiService(prismaWithLead() as never, provider);
    await expect(service.summarizeLead('lead_1', user)).rejects.toBeInstanceOf(GatewayTimeoutException);
  });

  it('maps a provider error to 502 without leaking provider details', async () => {
    const provider = providerWith(async () => {
      throw new AiProviderError('provider', 'HTTP 500 with secret body');
    });
    const service = new AiService(prismaWithLead() as never, provider);
    const error = await service.summarizeLead('lead_1', user).catch((e) => e);
    expect(error).toBeInstanceOf(BadGatewayException);
    expect(JSON.stringify(error.getResponse())).not.toContain('secret body');
  });

  it('rejects an empty summary from the provider', async () => {
    const provider = providerWith(async () => '   ');
    const service = new AiService(prismaWithLead() as never, provider);
    await expect(service.summarizeLead('lead_1', user)).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejects an invalid email JSON from the provider', async () => {
    const provider = providerWith(async () => '{"subject":"only subject"}');
    const service = new AiService(prismaWithLead() as never, provider);
    await expect(service.draftEmail('lead_1', {}, user)).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('returns a template email with placeholders when no key is configured', async () => {
    const provider = providerWith(async () => 'unused', false);
    const service = new AiService(prismaWithLead() as never, provider);
    const draft = await service.draftEmail('lead_1', {}, user);
    expect(draft.source).toBe('fallback');
    expect(draft.body).toContain('[');
    expect(draft.body).toContain('Alex Rep');
  });

  it('returns not found for a lead the caller cannot access', async () => {
    const service = new AiService(prismaWithLead(null) as never, providerWith(async () => 'x'));
    await expect(service.summarizeLead('lead_other', user)).rejects.toThrow('Lead not found');
  });
});

describe('fallback builders', () => {
  it('fallbackSummary only states facts from the record', () => {
    const text = fallbackSummary(lead);
    expect(text).toContain('Northwind Logistics');
    expect(text).toContain('Route licence');
  });

  it('fallbackEmail uses the company name as the topic', () => {
    expect(fallbackEmail(lead, 'Alex Rep').subject).toBe('Following up: Northwind Logistics');
  });
});
