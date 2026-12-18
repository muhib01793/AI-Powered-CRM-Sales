'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Card } from '@/components/card';
import { CompanyForm } from '@/components/company-form';
import { EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, secondaryButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Company } from '@/lib/types';

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync<Company>(() => api<Company>(`/companies/${id}`), [id]);
  const [editing, setEditing] = useState(false);

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorBanner message={error ?? 'Company not found'} />;

  return (
    <>
      <div className="mb-2 text-sm"><Link href="/companies" className="text-brand-700 hover:underline">← Companies</Link></div>
      <PageHeader
        title={data.name}
        subtitle={[data.industry, data.website].filter(Boolean).join(' · ') || 'No industry or website recorded'}
        actions={<button className={secondaryButtonClass} onClick={() => setEditing((v) => !v)}>{editing ? 'Close editor' : 'Edit company'}</button>}
      />
      {editing && <CompanyForm initial={data} onSaved={() => { setEditing(false); reload(); }} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Contacts">
          {(data.contacts ?? []).length === 0 ? <EmptyState message="No contacts yet." /> : (
            <ul className="divide-y divide-slate-100">
              {(data.contacts ?? []).map((c) => (
                <li key={c.id} className="py-3">
                  <Link href={`/contacts/${c.id}`} className="text-sm font-medium text-brand-700 hover:underline">{c.name}</Link>
                  <p className="text-xs text-slate-500">{c.email ?? c.phone ?? '—'}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Leads">
          {(data.leads ?? []).length === 0 ? <EmptyState message="No active leads." /> : (
            <ul className="divide-y divide-slate-100">
              {(data.leads ?? []).map((l) => (
                <li key={l.id} className="flex items-center justify-between py-3">
                  <Link href={`/leads/${l.id}`} className="text-sm font-medium text-brand-700 hover:underline">{l.name}</Link>
                  <StatusBadge value={l.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Deals">
          {(data.deals ?? []).length === 0 ? <EmptyState message="No open deals." /> : (
            <ul className="divide-y divide-slate-100">
              {(data.deals ?? []).map((d) => (
                <li key={d.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{d.title}</p>
                    <p className="text-xs text-slate-500">{formatMoney(d.value)}</p>
                  </div>
                  <StatusBadge value={d.stage} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
