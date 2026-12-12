'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { beginAccountLinkAction } from '../server/actions/index.ts';
import type { DomainErrorCode } from '../contracts/index.ts';
import { useErrorMessage } from './useErrorMessage.ts';

/** Starts the explicit LinkedIn link intent, then performs a full-page navigation to the provider. */
export function ConnectLinkedInButton({ returnPath }: { returnPath: string }) {
  const t = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  function onClick() {
    setError(null);
    startTransition(async () => {
      const res = await beginAccountLinkAction({ provider: 'linkedin', returnPath });
      if (!res.ok) {
        setError(res.code);
        return;
      }
      let target: URL;
      try {
        target = new URL(res.data.url, window.location.href);
      } catch {
        setError('TEMPORARY_FAILURE');
        return;
      }
      if (target.protocol !== 'https:' && target.protocol !== 'http:') {
        setError('TEMPORARY_FAILURE');
        return;
      }
      setRedirecting(true);
      window.location.assign(target.toString());
    });
  }

  const busy = pending || redirecting;
  return (
    <div className="stack">
      <button type="button" className="button--primary" onClick={onClick} disabled={busy} aria-disabled={busy} data-testid="connect-linkedin">
        {busy ? t('connecting') : t('connectLinkedIn')}
      </button>
      <div role="status" aria-live="polite" className="status">
        {busy ? <span className="visually-hidden">{t('connecting')}</span> : null}
      </div>
      <div role="alert" className="status">
        {error ? <p className="alert alert--error">{error === 'TEMPORARY_FAILURE' ? t('linkUnavailable') : errorMessage(error)}</p> : null}
      </div>
    </div>
  );
}
