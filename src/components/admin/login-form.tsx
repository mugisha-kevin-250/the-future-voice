'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole } from 'lucide-react';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: data.get('email'), password: data.get('password') }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Sign-in failed.');
      router.replace('/admin');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign-in failed.');
      setLoading(false);
    }
  }

  return (
    <form className="admin-login-form" onSubmit={submit}>
      <div className="login-icon"><LockKeyhole size={24} /></div>
      <p className="eyebrow">SECURE ACCESS</p>
      <h1>Administrator sign in</h1>
      <p className="form-intro">Manage channel synchronization, website videos and original stories.</p>
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required placeholder="admin@example.com" />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required placeholder="Your admin password" />
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button type="submit" className="button button-accent full-width" disabled={loading}>
        {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={18} />
      </button>
      <p className="form-note">Credentials and YouTube secrets are checked only on the backend.</p>
    </form>
  );
}
