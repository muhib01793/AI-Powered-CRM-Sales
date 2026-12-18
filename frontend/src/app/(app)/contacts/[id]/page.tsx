'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Card } from '@/components/card';
import { ContactForm } from '@/components/contact-form';
import { EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, secondaryButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Contact } from '@/lib/types';

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync<Contact>(() => api<Contact>(`/contacts/${id}`), [id]);
  const [editing, setEditing] = useState(false);

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorBanner message={error ?? 'Contact not found'} />;

  return (
    <>
      <div className="mb-2 text-sm"><Link href="/contacts" className="text-brand-700 hover:underline">← Contacts</Link></div>
      <PageHeader
        title={data.name}
        subtitle={data.company ? `${data.company.name}` : 'No company linked'}
        actions={
          <button className={secondaryButtonClass} onClick={() => setEditing((v) => !v)}>{editing ? 'Close editor' : 'Edit contact'}</button>
        }
      />
      <p className="mb-6 text-sm text-slate-600">{[data.email, data.phone].filter(Boolean).join(' · ') || 'No contact details'}</p>

      {editing && (
        <ContactForm
          initial={data}
          onSaved={() => { setEditing(false); reload(); }}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Leads">
          {(data.leads ?? []).length === 0 ? <EmptyState message="No leads linked." /> : (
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
          {(data.deals ?? []).length === 0 ? <EmptyState message="No open deals linked." /> : (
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
