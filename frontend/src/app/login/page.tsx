'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ErrorBanner, Field, Input, buttonClass } from '@/components/ui';
import { useAuth } from '@/lib/auth';

const SHOW_DEMO = process.env.NEXT_PUBLIC_SHOW_DEMO_HINT === 'true';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-brand-700 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <h1 className="text-2xl font-semibold text-slate-900">Sign in to AI-CRM</h1>
        <p className="mt-1 text-sm text-slate-500">Manage leads, deals and follow-ups in one place.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <ErrorBanner message={error} />
          <Field label="Email">
            <Input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button type="submit" className={`${buttonClass} w-full`} disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {SHOW_DEMO && (
          <p className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Local demo: admin@example.com or alex@example.com, password from SEED_ADMIN_PASSWORD (default ChangeMe123!).
          </p>
        )}
      </div>
    </div>
  );
}
