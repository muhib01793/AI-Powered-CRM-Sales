'use client';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/card';
import { ErrorBanner, Field, Input, Select, buttonClass } from '@/components/ui';
import { api, ApiError, LOOKUP_PAGE_SIZE } from '@/lib/api';
import { toQuery } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import type { Company, Contact, Paginated } from '@/lib/types';

/** Shared create/edit form for contacts. */
export function ContactForm({
  initial,
  onSaved,
  onCreated,
}: {
  initial?: Contact;
  onSaved?: () => void;
  onCreated?: () => void;
}) {
  const { data: companies } = useAsync<Paginated<Company>>(
    () => api<Paginated<Company>>(`/companies${toQuery({ pageSize: LOOKUP_PAGE_SIZE })}`),
    [],
  );
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    email: initial?.email ?? '',
    phone: initial?.phone ?? '',
    companyId: initial?.companyId ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const body = {
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      companyId: form.companyId || null,
    };
    try {
      if (initial) await api(`/contacts/${initial.id}`, { method: 'PATCH', body });
      else await api('/contacts', { method: 'POST', body });
      if (initial) onSaved?.();
      else onCreated?.();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save the contact');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={initial ? 'Edit contact' : 'New contact'} className="mb-6">
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-4" noValidate>
        <ErrorBanner message={error} />
        <Field label="Name *"><Input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <Field label="Company">
          <Select value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
            <option value="">No company</option>
            {(companies?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <div className="md:col-span-4">
          <button className={buttonClass} disabled={saving}>{saving ? 'Saving…' : initial ? 'Save changes' : 'Create contact'}</button>
        </div>
      </form>
    </Card>
  );
}
