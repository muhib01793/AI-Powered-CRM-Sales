'use client';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { EmptyState, ErrorBanner, Field, Input, PageHeader, Pagination, Select, Spinner, StatusBadge, buttonClass, cardClass, secondaryButtonClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { humanize, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useAuth } from '@/lib/auth';
import type { Paginated, UserRecord } from '@/lib/types';

export default function UsersPage() {
  const { user: me } = useAuth();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { data, loading, error: loadError, reload } = useAsync<Paginated<UserRecord>>(
    () => api<Paginated<UserRecord>>(`/users${toQuery({ page, pageSize: 10 })}`),
    [page],
  );

  async function toggleActive(target: UserRecord) {
    setError(null);
    try {
      await api(`/users/${target.id}`, { method: 'PATCH', body: { isActive: !target.isActive } });
      reload();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not update the user');
    }
  }

  if (me && me.role !== 'ADMIN') {
    return <EmptyState message="Only administrators can manage users." />;
  }

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Create sales accounts and activate or deactivate access"
        actions={<button className={buttonClass} onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'New user'}</button>}
      />
      {adding && <NewUserForm onCreated={() => { setAdding(false); reload(); }} />}
      <ErrorBanner message={error ?? loadError} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? <Spinner /> : !data || data.data.length === 0 ? <EmptyState message="No users yet." /> : (
          <>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Access</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-slate-700">{u.email}</td>
                    <td className="px-4 py-3">{humanize(u.role)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.id !== me?.id && (
                        <button className={secondaryButtonClass} onClick={() => toggleActive(u)}>
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </>
  );
}

function NewUserForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'SALES_REP' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/users', { method: 'POST', body: form });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not create the user');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="New user" className="mb-6">
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-5" noValidate>
        <ErrorBanner message={error} />
        <Field label="Name *"><Input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email *"><Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Temporary password *" hint="10+ characters, with a letter and a number">
          <Input required type="password" minLength={10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="SALES_REP">Sales representative</option>
            <option value="ADMIN">Administrator</option>
          </Select>
        </Field>
        <div className="flex items-end"><button className={buttonClass} disabled={saving}>{saving ? 'Creating…' : 'Create user'}</button></div>
      </form>
    </Card>
  );
}
