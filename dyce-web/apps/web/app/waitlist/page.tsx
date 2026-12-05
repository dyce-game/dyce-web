'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { track } from '@/lib/analytics';

type FormState = 'idle' | 'submitting' | 'success' | 'error';

function WaitlistForm() {
  const searchParams = useSearchParams();
  const venue = searchParams.get('venue') ?? '';
  const spot = searchParams.get('spot') ?? '';

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [state, setState] = useState<FormState>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setState('submitting');

    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name: name || undefined, venueSlug: venue || undefined, spotSlug: spot || undefined }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }

      track('waitlist_joined', { venue, spot });
      setState('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong');
      setState('error');
    }
  }

  if (state === 'success') {
    return (
      <div style={cardStyle}>
        <div style={{ fontSize: 56 }}>🎉</div>
        <h1 style={headingStyle}>You&apos;re on the list!</h1>
        <p style={subStyle}>
          We&apos;ll let you know when Dyce AR launches{venue ? ` at ${venue}` : ''}.
        </p>
      </div>
    );
  }

  return (
    <div style={cardStyle}>
      <div style={{ fontSize: 48, marginBottom: 4 }}>🎲</div>
      <h1 style={headingStyle}>Dyce AR</h1>
      <p style={subStyle}>
        AR games right on your table — no app needed.
        {venue ? ` Coming soon to ${venue}.` : ''}
      </p>

      <form onSubmit={handleSubmit} style={formStyle}>
        <input
          type="text"
          placeholder="Your name (optional)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={inputStyle}
          autoComplete="name"
        />
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={inputStyle}
          autoComplete="email"
        />

        {state === 'error' && (
          <div style={{ color: '#e74c3c', fontSize: 13, textAlign: 'center' }}>
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={state === 'submitting' || !email}
          style={{
            ...submitBtnStyle,
            opacity: state === 'submitting' || !email ? 0.5 : 1,
            cursor: state === 'submitting' || !email ? 'default' : 'pointer',
          }}
        >
          {state === 'submitting' ? 'Joining…' : 'Join the waitlist'}
        </button>
      </form>

      <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, marginTop: 8, textAlign: 'center' }}>
        No spam. Unsubscribe any time.
      </p>
    </div>
  );
}

export default function WaitlistPage() {
  return (
    <main style={pageStyle}>
      <Suspense fallback={<div style={cardStyle}><p style={subStyle}>Loading…</p></div>}>
        <WaitlistForm />
      </Suspense>
    </main>
  );
}

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#0d0d1a',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '32px 20px',
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: 16,
  maxWidth: 340,
  width: '100%',
};

const headingStyle: React.CSSProperties = {
  color: '#fff',
  fontSize: 26,
  fontWeight: 800,
  margin: 0,
};

const subStyle: React.CSSProperties = {
  color: 'rgba(255,255,255,0.55)',
  fontSize: 15,
  lineHeight: 1.5,
  margin: 0,
};

const formStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  width: '100%',
};

const inputStyle: React.CSSProperties = {
  padding: '14px 16px',
  background: 'rgba(255,255,255,0.07)',
  border: '1.5px solid rgba(255,255,255,0.12)',
  borderRadius: 12,
  color: '#fff',
  fontSize: 15,
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
};

const submitBtnStyle: React.CSSProperties = {
  padding: '14px',
  background: '#6c63ff',
  color: '#fff',
  border: 'none',
  borderRadius: 28,
  fontSize: 16,
  fontWeight: 700,
  width: '100%',
  minHeight: 48,
};
