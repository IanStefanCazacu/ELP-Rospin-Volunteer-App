'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { setVisibilityAction } from '../server/actions/index.ts';
import type { DomainErrorCode } from '../contracts/index.ts';
import { useErrorMessage } from './useErrorMessage.ts';

export function VisibilityToggle({ initialPublic }: { initialPublic: boolean }) {
  const t = useTranslations('privacy');
  const errorMessage = useErrorMessage();
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function onChange(next: boolean) {
    setSaved(false);
    setError(null);
    const previous = isPublic;
    setIsPublic(next);
    startTransition(async () => {
      const res = await setVisibilityAction({ visible: next });
      if (res.ok) {
        setIsPublic(res.data.profilePublic);
        setSaved(true);
      } else {
        setIsPublic(previous);
        setError(res.code);
      }
    });
  }

  return (
    <div className="stack">
      <label className="checkbox" htmlFor="profile-public">
        <input
          id="profile-public"
          type="checkbox"
          checked={isPublic}
          disabled={pending}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby="profile-public-status"
          data-testid="visibility-toggle"
        />
        <span>{t('toggleLabel')}</span>
      </label>
      <p id="profile-public-status" role="status" aria-live="polite" data-testid="visibility-status">
        <strong>{isPublic ? t('statusPublic') : t('statusHidden')}</strong>
        {saved ? <> {t('saved')}</> : null}
      </p>
      <div role="alert" className="status">
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </div>
  );
}
