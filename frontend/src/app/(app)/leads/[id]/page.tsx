'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import {
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Textarea,
  buttonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { api, ApiError, LOOKUP_PAGE_SIZE } from '@/lib/api';
import { ACTIVITY_TYPES, DEAL_STAGES, LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUSES } from '@/lib/constants';
import { formatDate, formatDateTime, formatMoney, humanize, toDateInput, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useAuth } from '@/lib/auth';
import type { ActivityType, EmailDraftResult, Lead, LeadScore, Paginated, SummaryResult, UserRecord } from '@/lib/types';

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError || err instanceof Error ? err.message : fallback;
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const leadId = params.id;
  const { user } = useAuth();

  const lead = useAsync<Lead>(() => api<Lead>(`/leads/${leadId}`), [leadId]);
  const score = useAsync<LeadScore>(() => api<LeadScore>(`/leads/${leadId}/score`), [leadId]);

  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, fallback: string) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      lead.reload();
      score.reload();
    } catch (err) {
      setActionError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  if (lead.loading && !lead.data) return <Spinner />;
  if (lead.error || !lead.data) {
    return (
      <>
        <ErrorBanner message={lead.error ?? 'Lead not found'} />
        <Link href="/leads" className="text-sm text-brand-700 hover:underline">Back to leads</Link>
      </>
    );
  }

  const l = lead.data;
  const openDeals = (l.deals ?? []).length;
  const pendingTasks = l.tasks ?? [];

  return (
    <>
      <div className="mb-2 text-sm">
        <Link href="/leads" className="text-brand-700 hover:underline">← Leads</Link>
      </div>
      <PageHeader
        title={l.name}
        subtitle={[l.company?.name, l.email, l.phone].filter(Boolean).join(' · ') || 'No contact details yet'}
        actions={
          <>
            <button className={secondaryButtonClass} onClick={() => setEditing((v) => !v)}>
              {editing ? 'Close editor' : 'Edit lead'}
            </button>
            {l.archivedAt ? (
              <button
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => run(() => api(`/leads/${l.id}/restore`, { method: 'POST' }), 'Could not restore')}
              >
                Restore
              </button>
            ) : (
              <button
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => run(() => api(`/leads/${l.id}/archive`, { method: 'POST' }), 'Could not archive')}
              >
                Archive
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge value={l.status} />
        <StatusBadge value={l.priority} />
        <span className="text-sm text-slate-600">Source: {humanize(l.source)}</span>
        <span className="text-sm text-slate-600">· Owner: {l.owner?.name ?? '—'}</span>
        {l.archivedAt && <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">Archived</span>}
      </div>

      <ErrorBanner message={actionError} />

      {editing && (
        <EditLeadForm
          lead={l}
          isAdmin={user?.role === 'ADMIN'}
          onSaved={() => { setEditing(false); lead.reload(); score.reload(); }}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Lead score" value={score.data ? `${score.data.score}/100` : '—'} hint={score.data ? `${humanize(score.data.likelihood)} conversion likelihood` : undefined} />
        <StatCard label="Open deals" value={String(openDeals)} />
        <StatCard label="Pending tasks" value={String(pendingTasks.length)} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <AiSummaryCard leadId={l.id} />
          <EmailDraftCard leadId={l.id} leadName={l.name} />
          <DealsCard lead={l} onChanged={() => lead.reload()} />
          <ActivitiesCard leadId={l.id} activities={l.activities ?? []} onChanged={() => lead.reload()} />
        </div>

        <div className="space-y-6">
          <Card title="Why this score">
            {!score.data ? (
              <Spinner label="Scoring…" />
            ) : (
              <>
                <p className="text-sm text-slate-600">Calculated from stored CRM data only.</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {score.data.factors.map((f) => (
                    <li key={f.label} className="flex justify-between gap-3">
                      <span className="text-slate-700">{f.label}</span>
                      <span className="font-medium text-slate-900">+{f.points}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <TasksCard leadId={l.id} tasks={pendingTasks} onChanged={() => lead.reload()} />

          <Card title="Notes">
            <p className="whitespace-pre-wrap text-sm text-slate-700">{l.notes || 'No notes yet.'}</p>
          </Card>
        </div>
      </div>
    </>
  );
}

function EditLeadForm({ lead, isAdmin, onSaved }: { lead: Lead; isAdmin: boolean; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: lead.name,
    email: lead.email ?? '',
    phone: lead.phone ?? '',
    source: lead.source,
    status: lead.status,
    priority: lead.priority,
    notes: lead.notes ?? '',
    ownerId: lead.ownerId,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { data: users } = useAsync<Paginated<UserRecord>>(
    () => (isAdmin ? api<Paginated<UserRecord>>(`/users${toQuery({ pageSize: LOOKUP_PAGE_SIZE, isActive: true })}`) : Promise.resolve(null as never)),
    [isAdmin],
  );

  const set = (key: keyof typeof form, value: string) => setForm((p) => ({ ...p, [key]: value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        source: form.source,
        status: form.status,
        priority: form.priority,
        notes: form.notes,
      };
      if (isAdmin && form.ownerId !== lead.ownerId) body.ownerId = form.ownerId;
      await api(`/leads/${lead.id}`, {
        method: 'PATCH',
        body: { ...body, email: form.email.trim() || null, phone: form.phone.trim() || null },
      });
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not save changes'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Edit lead" className="mb-6">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <ErrorBanner message={error} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Name"><Input value={form.name} onChange={(e) => set('name', e.target.value)} required minLength={2} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => set('status', e.target.value)}>
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => set('priority', e.target.value)}>
              {LEAD_PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
            </Select>
          </Field>
          <Field label="Source">
            <Select value={form.source} onChange={(e) => set('source', e.target.value)}>
              {LEAD_SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </Field>
          {isAdmin && (
            <Field label="Assigned to">
              <Select value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                {(users?.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {form.status === 'QUALIFIED' && lead.status !== 'QUALIFIED' && (
          <p className="rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-800">
            Marking this lead as Qualified automatically creates a follow-up task for its owner, once.
          </p>
        )}
        <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
        <button type="submit" className={buttonClass} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
    </Card>
  );
}

function AiSummaryCard({ leadId }: { leadId: string }) {
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function generate() {
    setError(null);
    setLoading(true);
    try {
      setResult(await api<SummaryResult>(`/ai/leads/${leadId}/summary`, { method: 'POST', body: {} }));
    } catch (err) {
      setError(errorMessage(err, 'Could not generate a summary'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card title="AI summary">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Uses this lead's saved details and notes. It does not change the record.
        </p>
        <button className={buttonClass} onClick={generate} disabled={loading}>
          {loading ? 'Generating…' : result ? 'Regenerate' : 'Generate summary'}
        </button>
      </div>
      <ErrorBanner message={error} />
      {result && (
        <>
          <p className="mb-2 text-xs text-slate-500">
            {result.source === 'openai' ? `AI-generated${result.model ? ` (${result.model})` : ''}` : 'Fallback: AI key not configured, built from CRM fields'}
            {' · '}{formatDateTime(result.generatedAt)}
          </p>
          <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">
            {result.content}
          </pre>
        </>
      )}
    </Card>
  );
}

function EmailDraftCard({ leadId, leadName }: { leadId: string; leadName: string }) {
  const [purpose, setPurpose] = useState('');
  const [tone, setTone] = useState<'formal' | 'friendly' | 'brief'>('friendly');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [meta, setMeta] = useState<EmailDraftResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function draft() {
    setError(null);
    setCopied(false);
    setLoading(true);
    try {
      const result = await api<EmailDraftResult>(`/ai/leads/${leadId}/email-draft`, {
        method: 'POST',
        body: { purpose: purpose || undefined, tone },
      });
      setSubject(result.subject);
      setBody(result.body);
      setMeta(result);
    } catch (err) {
      setError(errorMessage(err, 'Could not draft an email'));
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    await navigator.clipboard?.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
  }

  return (
    <Card title="AI email draft">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <Field label="Purpose (optional)">
            <Input value={purpose} maxLength={300} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Propose a demo next week" />
          </Field>
        </div>
        <Field label="Tone">
          <Select value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>
            <option value="friendly">Friendly</option>
            <option value="formal">Formal</option>
            <option value="brief">Brief</option>
          </Select>
        </Field>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button className={buttonClass} onClick={draft} disabled={loading}>
          {loading ? 'Drafting…' : body ? 'Draft again' : `Draft email to ${leadName.split(' ')[0]}`}
        </button>
        {meta && (
          <span className="text-xs text-slate-500">
            {meta.source === 'openai' ? 'AI draft' : 'Template (no AI key)'} · review before sending
          </span>
        )}
      </div>
      <ErrorBanner message={error} />
      {body && (
        <div className="mt-4 space-y-3">
          <Field label="Subject">
            <Input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Body">
            <Textarea rows={10} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div className="flex items-center gap-3">
            <button className={secondaryButtonClass} onClick={copy}>{copied ? 'Copied' : 'Copy to clipboard'}</button>
            <span className="text-xs text-slate-500">Nothing is sent automatically. Copy the draft into your email client.</span>
          </div>
        </div>
      )}
    </Card>
  );
}

function DealsCard({ lead, onChanged }: { lead: Lead; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: '', value: '', expectedCloseDate: '', stage: 'NEW_OPPORTUNITY' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/deals', {
        method: 'POST',
        body: {
          leadId: lead.id,
          title: form.title,
          value: Number(form.value),
          stage: form.stage,
          expectedCloseDate: form.expectedCloseDate || undefined,
        },
      });
      setForm({ title: '', value: '', expectedCloseDate: '', stage: 'NEW_OPPORTUNITY' });
      setAdding(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err, 'Could not create the deal'));
    } finally {
      setSaving(false);
    }
  }

  const deals = lead.deals ?? [];
  return (
    <Card title="Deals">
      <div className="mb-3 flex justify-end">
        <button className={secondaryButtonClass} onClick={() => setAdding((v) => !v)}>{adding ? 'Cancel' : 'Add deal'}</button>
      </div>
      {adding && (
        <form onSubmit={onSubmit} className="mb-5 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 md:grid-cols-4" noValidate>
          <ErrorBanner message={error} />
          <div className="md:col-span-2"><Field label="Title *"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field></div>
          <Field label="Value *"><Input required type="number" min={0} step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
          <Field label="Stage">
            <Select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
              {DEAL_STAGES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </Field>
          <Field label="Expected close"><Input type="date" value={form.expectedCloseDate} onChange={(e) => setForm({ ...form, expectedCloseDate: e.target.value })} /></Field>
          <div className="md:col-span-4"><button className={buttonClass} disabled={saving}>{saving ? 'Saving…' : 'Create deal'}</button></div>
        </form>
      )}
      {deals.length === 0 ? (
        <EmptyState message="No open deals for this lead." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {deals.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{d.title}</p>
                <p className="text-xs text-slate-500">
                  {formatMoney(d.value)}
                  {d.expectedCloseDate && ` · closes ${formatDate(d.expectedCloseDate)}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge value={d.stage} />
                <Link href="/deals" className="text-xs text-brand-700 hover:underline">Manage</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ActivitiesCard({ leadId, activities, onChanged }: { leadId: string; activities: { id: string; type: ActivityType; body: string; createdAt: string; author?: { name: string } }[]; onChanged: () => void }) {
  const [type, setType] = useState<ActivityType>('NOTE');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/activities', { method: 'POST', body: { leadId, type, body } });
      setBody('');
      onChanged();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the activity'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Activity history">
      <form onSubmit={onSubmit} className="mb-5 space-y-3" noValidate>
        <ErrorBanner message={error} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Field label="Type">
            <Select value={type} onChange={(e) => setType(e.target.value as ActivityType)}>
              {ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
            </Select>
          </Field>
          <div className="md:col-span-3">
            <Field label="Details *">
              <Input required maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened?" />
            </Field>
          </div>
        </div>
        <button className={buttonClass} disabled={saving || !body.trim()}>{saving ? 'Saving…' : 'Log activity'}</button>
      </form>
      {activities.length === 0 ? (
        <EmptyState message="No activity logged yet." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {activities.map((a) => (
            <li key={a.id} className="py-3">
              <p className="text-sm text-slate-800">{a.body}</p>
              <p className="mt-1 text-xs text-slate-500">{humanize(a.type)} · {a.author?.name} · {formatDateTime(a.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TasksCard({ leadId, tasks, onChanged }: { leadId: string; tasks: { id: string; title: string; dueDate: string; assigneeId: string }[]; onChanged: () => void }) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function addTask(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/tasks', { method: 'POST', body: { title, leadId, dueDate: new Date(dueDate).toISOString() } });
      setTitle('');
      setDueDate('');
      onChanged();
    } catch (err) {
      setError(errorMessage(err, 'Could not create the task'));
    } finally {
      setSaving(false);
    }
  }

  async function complete(taskId: string) {
    setError(null);
    try {
      await api(`/tasks/${taskId}`, { method: 'PATCH', body: { status: 'COMPLETED' } });
      onChanged();
    } catch (err) {
      setError(errorMessage(err, 'Could not update the task'));
    }
  }

  return (
    <Card title="Follow-up tasks">
      <ErrorBanner message={error} />
      {tasks.length === 0 ? (
        <EmptyState message="No pending tasks." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{t.title}</p>
                <p className="text-xs text-slate-500">Due {formatDateTime(t.dueDate)}</p>
              </div>
              <button className="text-xs font-medium text-brand-700 hover:underline" onClick={() => complete(t.id)}>
                Mark done
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addTask} className="mt-4 space-y-3 border-t border-slate-100 pt-4" noValidate>
        <Field label="New task"><Input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Due"><Input required type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
        <button className={secondaryButtonClass} disabled={saving || !title || !dueDate}>{saving ? 'Adding…' : 'Add task'}</button>
      </form>
    </Card>
  );
}
