'use client';

import { useState } from 'react';

export function DebugSkipLogin() {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleClick() {
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/debug-login', {
        method: 'POST',
      });

      if (!response.ok) {
        setError('Failed to sign in in debug mode');
        setSubmitting(false);
        return;
      }

      window.location.href = '/';
    } catch {
      setError('Failed to sign in in debug mode');
      setSubmitting(false);
    }
  }

  return (
    <div className="stack" style={{ alignItems: 'flex-start', gap: '0.4rem' }}>
      <button
        type="button"
        className="button small"
        style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}
        data-testid="debug-skip-login"
        disabled={submitting}
        onClick={handleClick}
      >
        {submitting ? 'Signing in...' : 'debug_skip_login'}
      </button>
      {error ? (
        <p className="small" role="alert" style={{ color: 'var(--color-danger, #b91c1c)', margin: 0 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
