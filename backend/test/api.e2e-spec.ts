/**
 * HTTP-level tests of the full Nest pipeline (guards, validation, ownership,
 * automation, AI error mapping). They use an in-memory Prisma fake, so they
 * run without PostgreSQL. Run with: npm run test:e2e
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { hashPassword } from '../src/auth/auth.service';
import { AppModule } from '../src/app.module';
import { configureApp, setupSwagger } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { AI_PROVIDER, AiChatRequest, AiProviderError } from '../src/ai/ai.provider';
import { createFakePrisma, FakePrisma } from './support/fake-prisma';

const PASSWORD = 'Secret123!';

describe('AI-CRM API (e2e)', () => {
  let app: INestApplication;
  let prisma: FakePrisma;
  let aiComplete: jest.Mock;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const passwordHash = await hashPassword(PASSWORD);
    prisma = createFakePrisma({
      users: [
        { id: 'u_admin', email: 'admin@example.com', name: 'Admin', role: 'ADMIN', isActive: true, passwordHash },
        { id: 'u_alex', email: 'alex@example.com', name: 'Alex', role: 'SALES_REP', isActive: true, passwordHash },
        { id: 'u_jordan', email: 'jordan@example.com', name: 'Jordan', role: 'SALES_REP', isActive: true, passwordHash },
      ],
    });
    aiComplete = jest.fn(async () => '{"subject":"Quick follow-up","body":"Hi Maya, following up."}');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AI_PROVIDER)
      .useValue({
        name: 'fake',
        model: 'fake-model',
        isConfigured: () => true,
        complete: (req: AiChatRequest) => aiComplete(req),
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    setupSwagger(app);
    await app.init();

    for (const [key, email] of [
      ['admin', 'admin@example.com'],
      ['alex', 'alex@example.com'],
      ['jordan', 'jordan@example.com'],
    ] as const) {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: PASSWORD });
      tokens[key] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  describe('API documentation', () => {
    it('generates an OpenAPI document that includes the core resources', async () => {
      const res = await http().get('/api/docs-json');
      expect(res.status).toBe(200);
      const paths = Object.keys(res.body.paths);
      expect(paths).toEqual(expect.arrayContaining(['/api/auth/login', '/api/leads', '/api/deals/{id}/stage', '/api/ai/leads/{id}/summary']));
    });
  });

  describe('authentication', () => {
    it('rejects a wrong password with 401 and a generic message', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'alex@example.com', password: 'nope-nope' });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid email or password');
    });

    it('rejects a request without a token', async () => {
      const res = await http().get('/api/leads');
      expect(res.status).toBe(401);
    });

    it('returns the current user for a valid token', async () => {
      const res = await http().get('/api/auth/me').set(auth('alex'));
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ email: 'alex@example.com', role: 'SALES_REP' });
      expect(res.body.passwordHash).toBeUndefined();
    });

    it('does not expose stack traces in error responses', async () => {
      const res = await http().get('/api/leads/does-not-exist').set(auth('alex'));
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toMatch(/at .*\.ts|stack/i);
    });
  });

  describe('validation', () => {
    it('returns 400 with field messages for an invalid payload', async () => {
      const res = await http().post('/api/leads').set(auth('alex')).send({ name: 'X', email: 'not-an-email', source: 'NOPE' });
      expect(res.status).toBe(400);
      const messages = (res.body.message as string[]).join(' ');
      expect(messages).toMatch(/email/);
      expect(messages).toMatch(/source/);
    });

    it('rejects unknown fields (whitelist + forbidNonWhitelisted)', async () => {
      const res = await http()
        .post('/api/leads')
        .set(auth('alex'))
        .send({ name: 'Valid Name', source: 'WEBSITE', passwordHash: 'x' });
      expect(res.status).toBe(400);
    });
  });

  describe('lead ownership and roles', () => {
    it('creates a lead owned by the calling rep', async () => {
      const res = await http()
        .post('/api/leads')
        .set(auth('alex'))
        .send({ name: 'Maya Patel', source: 'REFERRAL', priority: 'HIGH', email: 'maya@example.test' });
      expect(res.status).toBe(201);
      expect(res.body.ownerId).toBe('u_alex');
      ids.lead = res.body.id;
    });

    it('returns 404 (not 403) when another rep asks for the lead', async () => {
      const res = await http().get(`/api/leads/${ids.lead}`).set(auth('jordan'));
      expect(res.status).toBe(404);
    });

    it('blocks another rep from editing the lead', async () => {
      const res = await http().patch(`/api/leads/${ids.lead}`).set(auth('jordan')).send({ notes: 'hijack' });
      expect(res.status).toBe(404);
      expect(prisma._state.leads.find((l) => l.id === ids.lead)?.notes).toBeNull();
    });

    it('blocks another rep from scoring or drafting AI output for the lead', async () => {
      expect((await http().get(`/api/leads/${ids.lead}/score`).set(auth('jordan'))).status).toBe(404);
      expect((await http().post(`/api/ai/leads/${ids.lead}/summary`).set(auth('jordan'))).status).toBe(404);
      expect((await http().post(`/api/ai/leads/${ids.lead}/email-draft`).set(auth('jordan')).send({})).status).toBe(404);
    });

    it('does not let a rep reassign a lead to someone else', async () => {
      const res = await http().patch(`/api/leads/${ids.lead}`).set(auth('alex')).send({ ownerId: 'u_jordan' });
      expect(res.status).toBe(403);
    });

    it('does not let a rep create a lead for someone else', async () => {
      const res = await http()
        .post('/api/leads')
        .set(auth('jordan'))
        .send({ name: 'Someone Else', source: 'OTHER', ownerId: 'u_alex' });
      expect(res.status).toBe(403);
    });

    it('lets an admin see and reassign any lead', async () => {
      const get = await http().get(`/api/leads/${ids.lead}`).set(auth('admin'));
      expect(get.status).toBe(200);
      const patch = await http().patch(`/api/leads/${ids.lead}`).set(auth('admin')).send({ ownerId: 'u_jordan' });
      expect(patch.status).toBe(200);
      expect(patch.body.ownerId).toBe('u_jordan');
      // Put it back so later tests have a clear owner.
      await http().patch(`/api/leads/${ids.lead}`).set(auth('admin')).send({ ownerId: 'u_alex' });
    });

    it('does not let a rep reach admin-only user management', async () => {
      const res = await http().get('/api/users').set(auth('alex'));
      expect(res.status).toBe(403);
    });
  });

  describe('automation: lead qualified follow-up', () => {
    it('creates one task and one notification when the lead becomes Qualified', async () => {
      const res = await http().patch(`/api/leads/${ids.lead}`).set(auth('alex')).send({ status: 'QUALIFIED' });
      expect(res.status).toBe(200);
      expect(prisma._state.tasks.filter((t) => t.leadId === ids.lead)).toHaveLength(1);
      expect(prisma._state.notifications.filter((n) => n.userId === 'u_alex')).toHaveLength(1);
    });

    it('does not create a second task when the lead is re-qualified', async () => {
      await http().patch(`/api/leads/${ids.lead}`).set(auth('alex')).send({ status: 'CONTACTED' });
      const res = await http().patch(`/api/leads/${ids.lead}`).set(auth('alex')).send({ status: 'QUALIFIED' });
      expect(res.status).toBe(200);
      expect(prisma._state.tasks.filter((t) => t.leadId === ids.lead)).toHaveLength(1);
      expect(prisma._state.automationEvents.filter((e) => e.key.endsWith(ids.lead))).toHaveLength(1);
    });
  });

  describe('AI assistant', () => {
    it('returns an editable email draft without sending anything', async () => {
      const res = await http()
        .post(`/api/ai/leads/${ids.lead}/email-draft`)
        .set(auth('alex'))
        .send({ tone: 'friendly', purpose: 'Propose a demo' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ source: 'openai', subject: 'Quick follow-up' });
    });

    it('does not send the lead email address to the provider', async () => {
      aiComplete.mockClear();
      await http().post(`/api/ai/leads/${ids.lead}/summary`).set(auth('alex')).send({});
      const sent = aiComplete.mock.calls[0][0] as AiChatRequest;
      expect(sent.user).not.toContain('maya@example.test');
    });

    it('maps a provider timeout to 504', async () => {
      aiComplete.mockImplementationOnce(async () => {
        throw new AiProviderError('timeout', 'slow');
      });
      const res = await http().post(`/api/ai/leads/${ids.lead}/summary`).set(auth('alex')).send({});
      expect(res.status).toBe(504);
    });

    it('maps invalid provider JSON for an email draft to 502', async () => {
      aiComplete.mockImplementationOnce(async () => 'this is not json');
      const res = await http().post(`/api/ai/leads/${ids.lead}/email-draft`).set(auth('alex')).send({});
      expect(res.status).toBe(502);
    });

    it('maps an empty provider response to 502', async () => {
      aiComplete.mockImplementationOnce(async () => '');
      const res = await http().post(`/api/ai/leads/${ids.lead}/summary`).set(auth('alex')).send({});
      expect(res.status).toBe(502);
    });
  });

  describe('user management', () => {
    it('revokes access immediately when an admin deactivates a rep', async () => {
      const before = await http().get('/api/auth/me').set(auth('jordan'));
      expect(before.status).toBe(200);

      const deactivate = await http().patch('/api/users/u_jordan').set(auth('admin')).send({ isActive: false });
      expect(deactivate.status).toBe(200);

      const after = await http().get('/api/auth/me').set(auth('jordan'));
      expect(after.status).toBe(401);
    });
  });
});
