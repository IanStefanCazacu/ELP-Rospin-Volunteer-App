'use client';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { updateLevelsAction } from '../../server/actions/index.ts';
import type { DomainErrorCode } from '../../contracts/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { buildLevelUpdate, cascadeThresholdEdit, type LevelDraft, type LevelDraftError } from '../../view-models/levels.ts';

/** Full-set replacement editor (numbers are positional 1..n). */
export function LevelsEditor({ initial }: { initial: LevelDraft[] }) {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [drafts, setDrafts] = useState<LevelDraft[]>(initial);
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const [localError, setLocalError] = useState<LevelDraftError | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [adjusted, setAdjusted] = useState<{ from: number; to: number } | null>(null);
  /** Threshold value when the admin started editing a field (the cascade runs when editing ends). */
  const editing = useRef<{ index: number; previous: string } | null>(null);

  /** Moves later levels to follow an edited threshold; returns the drafts to use from now on. */
  function commitThresholdEdit(): LevelDraft[] {
    const edit = editing.current;
    editing.current = null;
    if (!edit) return drafts;
    const result = cascadeThresholdEdit(drafts, edit.index, edit.previous);
    if (result.adjusted.length > 0) {
      setDrafts(result.drafts);
      setAdjusted({ from: result.adjusted[0], to: result.adjusted[result.adjusted.length - 1] });
    }
    return result.drafts;
  }

  function update(i: number, patch: Partial<LevelDraft>) {
    setSaved(false);
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaved(false);
    setError(null);
    const built = buildLevelUpdate(commitThresholdEdit());
    if (!built.ok) {
      setLocalError(built.error);
      return;
    }
    setLocalError(null);
    startTransition(async () => {
      const res = await updateLevelsAction(built.input);
      if (res.ok) {
        setSaved(true);
        setAdjusted(null);
        router.refresh();
      } else {
        setError(res.code);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="levels-form">
      <div className="button-row" aria-label={t('levelsHeading')}>
        <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t('levelsPrevious')}</button>
        <p role="status">{t('levelsPage', { start: page * pageSize + 1, end: Math.min((page + 1) * pageSize, drafts.length), total: drafts.length })}</p>
        <button type="button" disabled={(page + 1) * pageSize >= drafts.length} onClick={() => setPage((p) => p + 1)}>{t('levelsNext')}</button>
      </div>
      {drafts.slice(page * pageSize, (page + 1) * pageSize).map((d, offset) => {
        const i = page * pageSize + offset;
        const id = (s: string) => `level-${i}-${s}`;
        return (
          <fieldset key={i}>
            <legend>{t('levelCaption', { number: i + 1 })}</legend>
            {i > 0 && <p className="muted small">{t('levelStepCost', { points: Number(d.threshold) - Number(drafts[i - 1].threshold) })}</p>}
            <div className="grid">
              <div className="field">
                <label htmlFor={id('threshold')}>{t('levelThreshold')}</label>
                <input id={id('threshold')} type="number" inputMode="numeric" min={0} step={1} required value={d.threshold} onFocus={() => { editing.current = { index: i, previous: d.threshold }; }}
                  onBlur={() => { commitThresholdEdit(); }}
                  onChange={(e) => update(i, { threshold: e.target.value })} />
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
        <button type="submit" className="button--primary" disabled={pending} aria-disabled={pending}>
          {pending ? tc('saving') : t('levelsSave')}
        </button>
      </div>
      <div role="status" aria-live="polite" className="status">
        {saved ? <p className="alert alert--success">{t('levelsSaved')}</p> : null}
        {adjusted && !saved ? <p className="alert" data-testid="levels-adjusted">{t('levelsAdjusted', adjusted)}</p> : null}
      </div>
      <div role="alert" className="status">
        {localError ? <p className="alert alert--error">{t(`levelsErrors.${localError}`)}</p> : null}
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </form>
  );
}
