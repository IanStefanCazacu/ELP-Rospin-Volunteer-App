'use client';
import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { updateLevelsAction } from '../../server/actions/index.ts';
import type { DomainErrorCode } from '../../contracts/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { buildLevelUpdate, type LevelDraft, type LevelDraftError } from '../../view-models/levels.ts';

/** Full-set replacement editor (numbers are positional 1..n). */
export function LevelsEditor({ initial }: { initial: LevelDraft[] }) {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [drafts, setDrafts] = useState<LevelDraft[]>(initial);
  const [localError, setLocalError] = useState<LevelDraftError | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function update(i: number, patch: Partial<LevelDraft>) {
    setSaved(false);
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaved(false);
    setError(null);
    const built = buildLevelUpdate(drafts);
    if (!built.ok) {
      setLocalError(built.error);
      return;
    }
    setLocalError(null);
    startTransition(async () => {
      const res = await updateLevelsAction(built.input);
      if (res.ok) {
        setSaved(true);
        router.refresh();
      } else {
        setError(res.code);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="levels-form">
      {drafts.map((d, i) => {
        const id = (s: string) => `level-${i}-${s}`;
        return (
          <fieldset key={i}>
            <legend>{t('levelCaption', { number: i + 1 })}</legend>
            <div className="grid">
              <div className="field">
                <label htmlFor={id('threshold')}>{t('levelThreshold')}</label>
                <input id={id('threshold')} type="number" inputMode="numeric" min={0} step={1} required value={d.threshold} onChange={(e) => update(i, { threshold: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor={id('ro')}>{t('levelLabelRo')}</label>
                <input id={id('ro')} type="text" lang="ro" maxLength={80} required value={d.labelRo} onChange={(e) => update(i, { labelRo: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor={id('en')}>{t('levelLabelEn')}</label>
                <input id={id('en')} type="text" lang="en" maxLength={80} required value={d.labelEn} onChange={(e) => update(i, { labelEn: e.target.value })} />
              </div>
            </div>
            <label className="checkbox" htmlFor={id('milestone')}>
              <input id={id('milestone')} type="checkbox" checked={d.credentialMilestone} onChange={(e) => update(i, { credentialMilestone: e.target.checked })} />
              <span>{t('levelMilestone')}</span>
            </label>
          </fieldset>
        );
      })}
      <div className="button-row">
        <button type="button" onClick={() => { setSaved(false); setDrafts((ds) => [...ds, { labelRo: '', labelEn: '', threshold: '', credentialMilestone: false }]); }}>
          {t('levelAdd')}
        </button>
        <button type="button" onClick={() => { setSaved(false); setDrafts((ds) => ds.slice(0, -1)); }} disabled={drafts.length <= 1} aria-disabled={drafts.length <= 1}>
          {t('levelRemove')}
        </button>
        <button type="submit" className="button--primary" disabled={pending} aria-disabled={pending}>
          {pending ? tc('saving') : t('levelsSave')}
        </button>
      </div>
      <div role="status" aria-live="polite" className="status">
        {saved ? <p className="alert alert--success">{t('levelsSaved')}</p> : null}
      </div>
      <div role="alert" className="status">
        {localError ? <p className="alert alert--error">{t(`levelsErrors.${localError}`)}</p> : null}
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </form>
  );
}
