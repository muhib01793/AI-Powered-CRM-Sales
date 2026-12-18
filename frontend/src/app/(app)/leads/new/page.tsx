'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ErrorBanner, Field, Input, PageHeader, Select, Textarea, buttonClass, cardClass, secondaryButtonClass } from '@/components/ui';
import { api, ApiError, LOOKUP_PAGE_SIZE } from '@/lib/api';
import { LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUSES } from '@/lib/constants';
import { humanize, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useAuth } from '@/lib/auth';
import type { Lead, Paginated, UserRecord } from '@/lib/types';
import Link from 'next/link';

export default function NewLeadPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    source: 'WEBSITE',
    status: 'NEW',
    priority: 'MEDIUM',
    notes: '',
    ownerId: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: users } = useAsync<Paginated<UserRecord>>(
    () => (user?.role === 'ADMIN' ? api<Paginated<UserRecord>>(`/users${toQuery({ pageSize: LOOKUP_PAGE_SIZE, isActive: true })}`) : Promise.resolve({ data: [], meta: { total: 0, page: 1, pageSize: 1, totalPages: 1 } })),
    [user?.role],
  );

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(([, v]) => v !== '' && v !== undefined),
      );
      const lead = await api<Lead>('/leads', { method: 'POST', body: payload });
      router.push(`/leads/${lead.id}`);
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save the lead');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="New lead" subtitle="Capture the details of a potential customer" />
      <form onSubmit={onSubmit} className={`${cardClass} max-w-3xl space-y-5 p-6`} noValidate>
        <ErrorBanner message={error} />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Field label="Name *">
            <Input required minLength={2} maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+1 555 0100" />
          </Field>
          <Field label="Source">
            <Select value={form.source} onChange={(e) => set('source', e.target.value)}>
              {LEAD_SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </Field>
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
          {user?.role === 'ADMIN' && (
            <Field label="Assigned to">
              <Select value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                <option value="">Me ({user.name})</option>
                {users?.data.filter((u) => u.role === 'SALES_REP').map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <Field label="Notes" hint="Notes are used to build AI summaries, so include useful context.">
          <Textarea rows={4} maxLength={5000} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="flex gap-3">
          <button type="submit" className={buttonClass} disabled={saving}>
            {saving ? 'Saving…' : 'Create lead'}
          </button>
          <Link href="/leads" className={secondaryButtonClass}>Cancel</Link>
        </div>
      </form>
    </>
  );
}
