'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, ErrorBanner, Field, PageHeader, Pagination, Select, Spinner, StatusBadge, cardClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { DEAL_STAGES } from '@/lib/constants';
import { formatDate, formatMoney, humanize, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Deal, Paginated } from '@/lib/types';

export default function DealsPage() {
  const [page, setPage] = useState(1);
  const [stage, setStage] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync<Paginated<Deal>>(
    () => api<Paginated<Deal>>(`/deals${toQuery({ page, pageSize: 10, stage, sortBy: 'updatedAt' })}`),
    [page, stage],
  );

  async function changeStage(deal: Deal, next: string) {
    setActionError(null);
    try {
      await api(`/deals/${deal.id}/stage`, { method: 'PATCH', body: { stage: next } });
      reload();
    } catch (err) {
      // A rep trying to reopen a closed deal gets the server's explanation here.
      setActionError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not change the stage');
    }
  }

  return (
    <>
      <PageHeader
        title="Deals"
        subtitle="Track opportunities through the sales pipeline. Create deals from a lead's page."
        actions={
          <Field label="Stage">
            <Select value={stage} onChange={(e) => { setPage(1); setStage(e.target.value); }} className="w-52">
              <option value="">All stages</option>
              {DEAL_STAGES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </Field>
        }
      />
      <ErrorBanner message={error ?? actionError} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? <Spinner /> : !data || data.data.length === 0 ? <EmptyState message="No deals match this filter." /> : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Deal</th>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Expected close</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Change stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((deal) => (
                    <tr key={deal.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{deal.title}</td>
                      <td className="px-4 py-3">
                        {deal.lead && <Link href={`/leads/${deal.lead.id}`} className="text-brand-700 hover:underline">{deal.lead.name}</Link>}
                      </td>
                      <td className="px-4 py-3">{formatMoney(deal.value)}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(deal.expectedCloseDate)}</td>
                      <td className="px-4 py-3"><StatusBadge value={deal.stage} /></td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Change stage for ${deal.title}`}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          value={deal.stage}
                          onChange={(e) => changeStage(deal, e.target.value)}
                        >
                          {DEAL_STAGES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Closed deals (Won or Lost) can only be reopened by an administrator. Every stage change is recorded in the deal history.
      </p>
    </>
  );
}
