'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Card } from '@/components/card';
import { ErrorBanner, PageHeader, Spinner, StatCard, StatusBadge, Input, Field, EmptyState, secondaryButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { LEAD_STATUSES } from '@/lib/constants';
import { formatDate, formatDateTime, formatMoney, humanize, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useAuth } from '@/lib/auth';
import type { DashboardSummary } from '@/lib/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, error, loading, reload } = useAsync<DashboardSummary>(
    () => api<DashboardSummary>(`/dashboard/summary${toQuery({ from, to })}`),
    [from, to],
  );

  const maxStatus = Math.max(1, ...LEAD_STATUSES.map((s) => data?.leads.byStatus[s] ?? 0));

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user?.name.split(' ')[0] ?? ''}`}
        subtitle={user?.role === 'ADMIN' ? 'Team-wide pipeline and activity' : 'Your leads, deals and follow-ups'}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="From">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            </Field>
            <Field label="To">
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
            </Field>
            <button className={secondaryButtonClass} onClick={() => { setFrom(''); setTo(''); reload(); }}>
              Last 30 days
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />
      {loading && !data && <Spinner />}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total leads" value={String(data.leads.total)} hint="Active, not archived" />
            <StatCard
              label="Open pipeline"
              value={formatMoney(data.pipeline.openValue)}
              hint={`${data.pipeline.openDeals} open deal(s)`}
            />
            <StatCard
              label="Won revenue"
              value={formatMoney(data.pipeline.wonValue)}
              hint={`${data.pipeline.wonDeals} deal(s) closed in range`}
            />
            <StatCard
              label="Tasks"
              value={String(data.tasks.pending)}
              hint={`${data.tasks.overdue} overdue`}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card title="Leads by status" className="lg:col-span-2">
              <ul className="space-y-3">
                {LEAD_STATUSES.map((status) => {
                  const count = data.leads.byStatus[status];
                  return (
                    <li key={status} className="flex items-center gap-3 text-sm">
                      <span className="w-28 shrink-0 text-slate-600">{humanize(status)}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-500 transition-all"
                          style={{ width: `${(count / maxStatus) * 100}%` }}
                          aria-hidden
                        />
                      </div>
                      <span className="w-10 text-right font-medium text-slate-800">{count}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Card title="Upcoming tasks">
              {data.tasks.upcoming.length === 0 ? (
                <EmptyState message="No upcoming tasks." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.tasks.upcoming.map((task) => (
                    <li key={task.id} className="py-3">
                      <p className="text-sm font-medium text-slate-900">{task.title}</p>
                      <p className="text-xs text-slate-500">
                        Due {formatDateTime(task.dueDate)}
                        {task.lead && (
                          <>
                            {' · '}
                            <Link className="text-brand-700 hover:underline" href={`/leads/${task.lead.id}`}>
                              {task.lead.name}
                            </Link>
                          </>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {data.representatives.length > 0 && (
            <Card title={user?.role === 'ADMIN' ? 'Sales team' : 'My summary'}>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Representative</th>
                      <th className="px-4 py-3">Leads</th>
                      <th className="px-4 py-3">Open deals</th>
                      <th className="px-4 py-3">Won value</th>
                      <th className="px-4 py-3">Overdue tasks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.representatives.map((rep) => (
                      <tr key={rep.userId}>
                        <td className="px-4 py-3 font-medium text-slate-900">{rep.name}</td>
                        <td className="px-4 py-3">{rep.leads}</td>
                        <td className="px-4 py-3">{rep.openDeals}</td>
                        <td className="px-4 py-3">{formatMoney(rep.wonValue)}</td>
                        <td className="px-4 py-3">{rep.overdueTasks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Recent leads">
              {data.recentLeads.length === 0 ? (
                <EmptyState message="No leads yet." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentLeads.map((lead) => (
                    <li key={lead.id} className="flex items-center justify-between py-3">
                      <Link href={`/leads/${lead.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                        {lead.name}
                      </Link>
                      <div className="flex items-center gap-3">
                        <StatusBadge value={lead.status} />
                        <span className="text-xs text-slate-500">{formatDate(lead.createdAt)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Recent activity">
              {data.recentActivities.length === 0 ? (
                <EmptyState message="No activity logged yet." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentActivities.map((a) => (
                    <li key={a.id} className="py-3">
                      <p className="text-sm text-slate-800">{a.body}</p>
                      <p className="text-xs text-slate-500">
                        {humanize(a.type)} by {a.author.name} · {formatDateTime(a.createdAt)}
                        {a.lead && ` · ${a.lead.name}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
