'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { EmptyState, ErrorBanner, Field, Input, PageHeader, Pagination, Select, Spinner, buttonClass, cardClass, secondaryButtonClass } from '@/components/ui';
import { api, ApiError, LOOKUP_PAGE_SIZE } from '@/lib/api';
import { toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Contact, Paginated } from '@/lib/types';
import { ContactForm } from '@/components/contact-form';

export default function ContactsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const { data, error, loading, reload } = useAsync<Paginated<Contact>>(
    () => api<Paginated<Contact>>(`/contacts${toQuery({ page, pageSize: 10, q: query })}`),
    [page, query],
  );

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle="People you work with, linked to their companies"
        actions={<button className={buttonClass} onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'New contact'}</button>}
      />
      {adding && (
        <ContactForm onCreated={() => { setAdding(false); reload(); }} />
      )}
      <form
        className={`${cardClass} mb-4 flex gap-2 p-4`}
        onSubmit={(e: FormEvent) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}
      >
        <Input placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className={secondaryButtonClass}>Search</button>
      </form>
      <ErrorBanner message={error} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? (
          <Spinner />
        ) : !data || data.data.length === 0 ? (
          <EmptyState message="No contacts found." />
        ) : (
          <>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3"><Link href={`/contacts/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.name}</Link></td>
                    <td className="px-4 py-3 text-slate-700">{c.company?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{c.email ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{c.phone ?? '—'}</td>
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
