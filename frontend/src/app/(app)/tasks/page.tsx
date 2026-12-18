'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { EmptyState, ErrorBanner, Field, Input, PageHeader, Pagination, Select, Spinner, StatusBadge, buttonClass, cardClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Paginated, Task } from '@/lib/types';

const VIEWS = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'overdue', label: 'Overdue' },
] as const;

export default function TasksPage() {
  const [page, setPage] = useState(1);
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('all');
  const [status, setStatus] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, loading, error: loadError, reload } = useAsync<Paginated<Task>>(
    () => api<Paginated<Task>>(`/tasks${toQuery({ page, pageSize: 10, view, status })}`),
    [page, view, status],
  );

  async function addTask(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/tasks', { method: 'POST', body: { title: title.trim(), dueDate: new Date(dueDate).toISOString() } });
      setTitle('');
      setDueDate('');
      reload();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not create the task');
    } finally {
      setSaving(false);
    }
  }

  async function setTaskStatus(task: Task, next: 'COMPLETED' | 'CANCELLED') {
    setError(null);
    try {
      await api(`/tasks/${task.id}`, { method: 'PATCH', body: { status: next } });
      reload();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not update the task');
    }
  }

  return (
    <>
      <PageHeader title="Tasks" subtitle="Follow-ups assigned to you" />

      <Card title="Add a task" className="mb-6">
        <form onSubmit={addTask} className="grid grid-cols-1 gap-4 md:grid-cols-4" noValidate>
          <ErrorBanner message={error} />
          <div className="md:col-span-2"><Field label="Title *"><Input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field></div>
          <Field label="Due *"><Input required type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          <div className="flex items-end"><button className={buttonClass} disabled={saving || !title || !dueDate}>{saving ? 'Adding…' : 'Add task'}</button></div>
        </form>
      </Card>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div role="tablist" aria-label="Task view" className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              role="tab"
              aria-selected={view === v.value}
              onClick={() => { setPage(1); setView(v.value); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === v.value ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <Field label="Status">
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className="w-44">
            <option value="">Any</option>
            <option value="PENDING">Pending</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </Field>
      </div>

      <ErrorBanner message={loadError} />
      <div className={`${cardClass} overflow-hidden`}>
        {loading && !data ? <Spinner /> : !data || data.data.length === 0 ? <EmptyState message="No tasks in this view." /> : (
          <>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Related lead</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((task) => (
                  <tr key={task.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{task.title}</td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(task.dueDate)}</td>
                    <td className="px-4 py-3">
                      {task.lead ? <Link href={`/leads/${task.lead.id}`} className="text-brand-700 hover:underline">{task.lead.name}</Link> : '—'}
                    </td>
                    <td className="px-4 py-3"><StatusBadge value={task.status} /></td>
                    <td className="px-4 py-3">
                      {task.status === 'PENDING' && (
                        <div className="flex gap-3 text-xs font-medium">
                          <button className="text-brand-700 hover:underline" onClick={() => setTaskStatus(task, 'COMPLETED')}>Complete</button>
                          <button className="text-slate-500 hover:underline" onClick={() => setTaskStatus(task, 'CANCELLED')}>Cancel</button>
                        </div>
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
