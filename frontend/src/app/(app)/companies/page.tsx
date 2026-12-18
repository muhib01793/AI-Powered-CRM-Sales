'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { EmptyState, ErrorBanner, Field, Input, PageHeader, Pagination, Spinner, buttonClass, cardClass, secondaryButtonClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Company, Paginated } from '@/lib/types';
import { CompanyForm } from '@/components/company-form';

export default function CompaniesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const { data, error, loading, reload } = useAsync<Paginated<Company>>(
    () => api<Paginated<Company>>(`/companies${toQuery({ page, pageSize: 10, q: query, sortBy: 'name', sortOrder: 'asc' })}`),
    [page, query],
  );

  return (
    <>
      <PageHeader
        title="Companies"
        subtitle="Organisations your leads and contacts belong to"
        actions={<button className={buttonClass} onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'New company'}</button>}
      />
      {adding && <CompanyForm onCreated={() => { setAdding(false); reload(); }} />}
      <form className={`${cardClass} mb-4 flex gap-2 p-4`} onSubmit={(e: FormEvent) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
        <Input placeholder="Search by name or industry" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className={secondaryButtonClass}>Search</button>
      </form>
      <ErrorBanner message={error} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? <Spinner /> : !data || data.data.length === 0 ? <EmptyState message="No companies yet." /> : (
          <>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Industry</th>
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Contacts</th>
                  <th className="px-4 py-3">Leads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3"><Link href={`/companies/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.name}</Link></td>
                    <td className="px-4 py-3 text-slate-700">{c.industry ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{c.website ?? '—'}</td>
                    <td className="px-4 py-3">{c._count?.contacts ?? 0}</td>
                    <td className="px-4 py-3">{c._count?.leads ?? 0}</td>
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
