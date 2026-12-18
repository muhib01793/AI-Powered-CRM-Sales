'use client';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { ErrorBanner, Field, Input, buttonClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import type { Company } from '@/lib/types';

export function CompanyForm({ initial, onCreated, onSaved }: { initial?: Company; onCreated?: () => void; onSaved?: () => void }) {
  const [form, setForm] = useState({ name: initial?.name ?? '', website: initial?.website ?? '', industry: initial?.industry ?? '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const body = { name: form.name.trim(), website: form.website.trim() || undefined, industry: form.industry.trim() || undefined };
    try {
      if (initial) {
        await api(`/companies/${initial.id}`, { method: 'PATCH', body: { ...body, website: form.website.trim() || null, industry: form.industry.trim() || null } });
        onSaved?.();
      } else {
        await api('/companies', { method: 'POST', body });
        onCreated?.();
      }
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save the company');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={initial ? 'Edit company' : 'New company'} className="mb-6">
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-4" noValidate>
        <ErrorBanner message={error} />
        <Field label="Name *"><Input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Website"><Input type="url" placeholder="https://" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
        <Field label="Industry"><Input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} /></Field>
        <div className="flex items-end"><button className={buttonClass} disabled={saving}>{saving ? 'Saving…' : initial ? 'Save' : 'Create company'}</button></div>
      </form>
    </Card>
  );
}
