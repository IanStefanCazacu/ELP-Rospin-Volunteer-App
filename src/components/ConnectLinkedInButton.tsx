'use client';
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { beginAccountLinkAction, confirmWithCodeAction } from '../server/actions/index.ts';
import type { DomainErrorCode } from '../contracts/index.ts';
import { useErrorMessage } from './useErrorMessage.ts';

/**
 * Starts the explicit LinkedIn link intent, then performs a full-page navigation to the provider.
 * When the sign-in is not recent: provider users confirm with their provider and come back with
 * `autoStart` (the link continues without a second click); code users confirm inline with their code.
 */
export function ConnectLinkedInButton({ returnPath, autoStart = false }: { returnPath: string; autoStart?: boolean }) {
  const t = useTranslations('common');
  const errorMessage = useErrorMessage();
  const codeId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [codeError, setCodeError] = useState(false);
  const started = useRef(false);

  function navigate(url: string, { allowReauth }: { allowReauth: boolean }) {
    let target: URL;
    try {
      target = new URL(url, window.location.href);
    } catch {
      setError('TEMPORARY_FAILURE');
      return;
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
      setError('TEMPORARY_FAILURE');
      return;
    }
    // Coming back from a re-authentication must not bounce to it again (no redirect loop).
    if (!allowReauth && target.origin === window.location.origin && target.pathname.startsWith('/api/auth/signin/')) {
      setError('UNAUTHENTICATED');
      return;
    }
    setRedirecting(true);
    window.location.assign(target.toString());
  }

  function begin(opts: { allowReauth: boolean }) {
    setError(null);
    startTransition(async () => {
      const res = await beginAccountLinkAction({ provider: 'linkedin', returnPath });
      if (!res.ok) {
        setError(res.code);
        return;
      }
      if ('confirmWithCode' in res.data) {
        setNeedsCode(true);
        return;
      }
      navigate(res.data.url, opts);
    });
  }

  function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '');
    setCodeError(false);
    setError(null);
    startTransition(async () => {
      const res = await confirmWithCodeAction({ code });
      if (!res.ok) {
        if (res.code === 'VALIDATION_FAILED') setCodeError(true);
        else setError(res.code);
        return;
      }
      setNeedsCode(false);
      begin({ allowReauth: false });
    });
  }

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      begin({ allowReauth: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const busy = pending || redirecting;
  return (
    <div className="stack">
      {needsCode ? (
        <form onSubmit={confirm} className="stack" data-testid="confirm-code-form">
          <div className="field">
            <label htmlFor={codeId}>{t('confirmCodeLabel')}</label>
            <p className="field__hint" id={`${codeId}-hint`}>{t('confirmCodeHint')}</p>
            <input id={codeId} name="code" type="text" required autoComplete="off" autoCapitalize="characters"
              spellCheck={false} maxLength={20} aria-describedby={`${codeId}-hint`} aria-invalid={codeError || undefined} />
          </div>
          <button type="submit" className="button--primary" disabled={busy} aria-disabled={busy}>
            {busy ? t('connecting') : t('confirmCodeSubmit')}
          </button>
        </form>
      ) : (
        <button type="button" className="button--primary" onClick={() => begin({ allowReauth: true })} disabled={busy} aria-disabled={busy} data-testid="connect-linkedin">
          {busy ? t('connecting') : t('connectLinkedIn')}
        </button>
      )}
      <div role="status" aria-live="polite" className="status">
        {busy ? <span className="visually-hidden">{t('connecting')}</span> : null}
      </div>
      <div role="alert" className="status">
        {codeError ? <p className="alert alert--error">{t('confirmCodeInvalid')}</p> : null}
        {error ? <p className="alert alert--error">{error === 'TEMPORARY_FAILURE' ? t('linkUnavailable') : errorMessage(error)}</p> : null}
      </div>
    </div>
  );
}
