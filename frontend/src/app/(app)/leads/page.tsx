'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { EmptyState, ErrorBanner, Field, Input, PageHeader, Pagination, Select, Spinner, StatusBadge, buttonClass, cardClass, secondaryButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { LEAD_SOURCES, LEAD_STATUSES } from '@/lib/constants';
import { formatDate, humanize, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Lead, Paginated } from '@/lib/types';

const PAGE_SIZE = 10;

export default function LeadsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [archived, setArchived] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');

  const { data, error, loading } = useAsync<Paginated<Lead>>(
    () =>
      api<Paginated<Lead>>(
        `/leads${toQuery({ page, pageSize: PAGE_SIZE, q: query, status, source, archived, sortBy, sortOrder: sortBy === 'name' ? 'asc' : 'desc' })}`,
      ),
    [page, query, status, source, archived, sortBy],
  );

  function onSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  }

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Potential customers you are working on"
        actions={
          <Link href="/leads/new" className={buttonClass}>
            New lead
          </Link>
        }
      />

      <div className={`${cardClass} mb-4 p-4`}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <form onSubmit={onSearch} className="md:col-span-4">
            <Field label="Search by name or email">
              <div className="flex gap-2">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Maya" />
                <button type="submit" className={secondaryButtonClass}>
                  Search
                </button>
              </div>
            </Field>
          </form>
          <div className="md:col-span-2">
            <Field label="Status">
              <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
                <option value="">All</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>{humanize(s)}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Source">
              <Select value={source} onChange={(e) => { setPage(1); setSource(e.target.value); }}>
                <option value="">All</option>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>{humanize(s)}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Sort by">
              <Select value={sortBy} onChange={(e) => { setPage(1); setSortBy(e.target.value); }}>
                <option value="createdAt">Newest</option>
                <option value="updatedAt">Recently updated</option>
                <option value="name">Name</option>
                <option value="priority">Priority</option>
              </Select>
            </Field>
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700 md:col-span-2">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={archived}
              onChange={(e) => { setPage(1); setArchived(e.target.checked); }}
            />
            Show archived
          </label>
        </div>
      </div>

      <ErrorBanner message={error} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? (
          <Spinner />
        ) : !data || data.data.length === 0 ? (
          <EmptyState message="No leads match these filters." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.data.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link href={`/leads/${lead.id}`} className="font-medium text-brand-700 hover:underline">
                          {lead.name}
                        </Link>
                        {lead.email && <p className="text-xs text-slate-500">{lead.email}</p>}
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={lead.status} /></td>
                      <td className="px-4 py-3"><StatusBadge value={lead.priority} /></td>
                      <td className="px-4 py-3 text-slate-700">{humanize(lead.source)}</td>
                      <td className="px-4 py-3 text-slate-700">{lead.owner?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(lead.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </>
  );
}
