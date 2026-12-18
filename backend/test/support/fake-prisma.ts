/**
 * Small in-memory stand-in for the PrismaService methods the API tests use.
 * It supports equality matching, `{ not: null }`, partial `include`s for
 * owner/author lookups, and serialised transactions with rollback.
 *
 * It exists so the HTTP tests can run without a PostgreSQL server. The unique
 * constraint on AutomationEvent.key is emulated the same way the database
 * enforces it (P2002), so duplicate-automation tests are meaningful.
 */
import { Prisma } from '@prisma/client';

type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  for (const [key, expected] of Object.entries(where)) {
    if (expected === undefined) continue;
    if (expected !== null && typeof expected === 'object' && !(expected instanceof Date)) {
      if ('not' in expected) {
        const isNull = row[key] === null || row[key] === undefined;
        if (expected.not === null ? isNull : row[key] === expected.not) return false;
        continue;
      }
      throw new Error(`fake-prisma: unsupported operator for ${key}`);
    }
    if ((row[key] ?? null) !== expected) return false;
  }
  return true;
}

function applyData(row: Row, data: Row = {}): Row {
  const next = { ...row };
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) next[k] = v;
  }
  next.updatedAt = new Date();
  return next;
}

export interface FakeState {
  users: Row[];
  leads: Row[];
  tasks: Row[];
  notifications: Row[];
  automationEvents: Row[];
}

export function createFakePrisma(seed: Partial<FakeState> = {}) {
  const state: FakeState = {
    users: seed.users ?? [],
    leads: seed.leads ?? [],
    tasks: seed.tasks ?? [],
    notifications: seed.notifications ?? [],
    automationEvents: seed.automationEvents ?? [],
  };
  let seq = 0;
  const id = (prefix: string) => `${prefix}_${++seq}`;

  const pickUser = (u: Row | undefined, select?: Row) => {
    if (!u) return null;
    if (!select) return { ...u };
    const out: Row = {};
    for (const k of Object.keys(select)) if (select[k]) out[k] = u[k];
    return out;
  };
  // Adds the relations a lead query asks for. Relations the tests never populate come back empty,
  // as they would from PostgreSQL when no rows are linked.
  const ownerOf = (lead: Row, include?: Row) => {
    if (!include) return lead;
    const out: Row = { ...lead };
    if (include.owner) out.owner = pickUser(state.users.find((u) => u.id === lead.ownerId), { id: true, name: true });
    if (include.company) out.company = null;
    if (include.contact) out.contact = null;
    if (include.activities) out.activities = [];
    if (include.deals) out.deals = [];
    if (include.tasks) out.tasks = [];
    return out;
  };

  const fake = {
    _state: state,

    user: {
      findUnique: async ({ where, select }: { where: Row; select?: Row }) => {
        const found = state.users.find((u) => matches(u, where));
        return pickUser(found, select);
      },
      update: async ({ where, data, select }: { where: Row; data: Row; select?: Row }) => {
        const idx = state.users.findIndex((u) => matches(u, where));
        if (idx < 0) throw new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: 'test' });
        state.users[idx] = applyData(state.users[idx], data);
        return pickUser(state.users[idx], select);
      },
    },

    lead: {
      findFirst: async ({ where, include }: { where?: Row; include?: Row } = {}) => {
        const found = state.leads.find((l) => matches(l, where));
        return found ? ownerOf(found, include) : null;
      },
      create: async ({ data, include }: { data: Row; include?: Row }) => {
        const now = new Date();
        const row: Row = {
          id: id('lead'),
          source: 'OTHER',
          status: 'NEW',
          priority: 'MEDIUM',
          email: null,
          phone: null,
          notes: null,
          companyId: null,
          contactId: null,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.leads.push(row);
        return ownerOf(row, include);
      },
      update: async ({ where, data, include }: { where: Row; data: Row; include?: Row }) => {
        const idx = state.leads.findIndex((l) => matches(l, where));
        if (idx < 0) throw new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: 'test' });
        state.leads[idx] = applyData(state.leads[idx], data);
        return ownerOf(state.leads[idx], include);
      },
      count: async ({ where }: { where?: Row } = {}) => state.leads.filter((l) => matches(l, where)).length,
    },

    company: { count: async () => 0 },
    contact: { count: async () => 0 },

    task: {
      create: async ({ data }: { data: Row }) => {
        const row = { id: id('task'), status: 'PENDING', completedAt: null, createdAt: new Date(), updatedAt: new Date(), ...data };
        state.tasks.push(row);
        return row;
      },
    },

    notification: {
      create: async ({ data }: { data: Row }) => {
        const row = { id: id('notif'), isRead: false, createdAt: new Date(), ...data };
        state.notifications.push(row);
        return row;
      },
    },

    automationEvent: {
      create: async ({ data }: { data: Row }) => {
        if (state.automationEvents.some((e) => e.key === data.key)) {
          // Same error the real unique index raises.
          throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`key`)', {
            code: 'P2002',
            clientVersion: 'test',
          });
        }
        const row = { id: id('evt'), createdAt: new Date(), ...data };
        state.automationEvents.push(row);
        return row;
      },
    },

    // Transactions run one at a time and roll back when the callback throws.
    _queue: Promise.resolve() as Promise<unknown>,
    $transaction(arg: unknown): Promise<any> {
      if (Array.isArray(arg)) return Promise.all(arg as Promise<unknown>[]);
      const run = async () => {
        const snapshot = JSON.stringify(state, (_k, v) => v);
        try {
          return await (arg as (tx: unknown) => Promise<unknown>)(this);
        } catch (error) {
          const restored = JSON.parse(snapshot, (_k, v) =>
            typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : v,
          ) as FakeState;
          Object.assign(state, restored);
          throw error;
        }
      };
      const next = this._queue.then(run, run);
      this._queue = next.catch(() => undefined);
      return next;
    },
  };

  return fake;
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;
