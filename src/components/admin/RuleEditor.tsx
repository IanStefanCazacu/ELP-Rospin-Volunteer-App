'use client';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { updatePointRuleAction } from '../../server/actions/index.ts';
import { MAX_ABS_POINTS, type DomainErrorCode, type PointRuleDTO } from '../../contracts/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { parseOptionalPositiveInt } from '../../view-models/levels.ts';
import { pickLocalized } from '../../view-models/format.ts';

export function RuleEditor({ rule }: { rule: PointRuleDTO }) {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const uid = useId();
  const [points, setPoints] = useState(String(rule.points));
  const [enabled, setEnabled] = useState(rule.enabled);
  const [dailyCap, setDailyCap] = useState(rule.dailyCap === null ? '' : String(rule.dailyCap));
  const [labelRo, setLabelRo] = useState(rule.labelRo);
  const [labelEn, setLabelEn] = useState(rule.labelEn);
  const [savedVersion, setSavedVersion] = useState<number | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavedVersion(null);
    setError(null);
    const p = parseOptionalPositiveInt(points);
    const cap = parseOptionalPositiveInt(dailyCap);
    if (typeof p !== 'number' || p > MAX_ABS_POINTS || cap === undefined || !labelRo.trim() || !labelEn.trim()) {
      setError('VALIDATION_FAILED');
      return;
    }
    startTransition(async () => {
      const res = await updatePointRuleAction({ code: rule.code, points: p, enabled, dailyCap: cap, labelRo: labelRo.trim(), labelEn: labelEn.trim() });
      if (res.ok) {
        setSavedVersion(res.data.version);
        router.refresh();
      } else {
        setError(res.code);
      }
    });
  }

  const id = (s: string) => `${uid}-${s}`;
  return (
    <form onSubmit={onSubmit} noValidate data-testid={`rule-${rule.code}`}>
      <fieldset>
        <legend>{pickLocalized(rule, 'label', locale)}</legend>
        <p className="muted small">{t('ruleMeta', { code: rule.code, version: rule.version })}</p>
        <div className="grid">
          <div className="field">
            <label htmlFor={id('points')}>{t('rulePoints')}</label>
            <input id={id('points')} type="number" inputMode="numeric" min={1} max={MAX_ABS_POINTS} step={1} required value={points} onChange={(e) => setPoints(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={id('cap')}>{t('ruleDailyCap')}</label>
            <input id={id('cap')} type="number" inputMode="numeric" min={1} step={1} value={dailyCap} onChange={(e) => setDailyCap(e.target.value)} aria-describedby={id('cap-hint')} />
            <p id={id('cap-hint')} className="field__hint">{t('ruleDailyCapHint')}</p>
          </div>
          <div className="field">
            <label htmlFor={id('ro')}>{t('ruleLabelRo')}</label>
            <input id={id('ro')} type="text" lang="ro" maxLength={80} required value={labelRo} onChange={(e) => setLabelRo(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={id('en')}>{t('ruleLabelEn')}</label>
            <input id={id('en')} type="text" lang="en" maxLength={80} required value={labelEn} onChange={(e) => setLabelEn(e.target.value)} />
          </div>
        </div>
        <label className="checkbox" htmlFor={id('enabled')}>
          <input id={id('enabled')} type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span>{t('ruleEnabled')}</span>
        </label>
        <div className="field">
          <button type="submit" disabled={pending} aria-disabled={pending}>{pending ? tc('saving') : t('ruleSave')}</button>
        </div>
        <div role="status" aria-live="polite" className="status">
          {savedVersion !== null ? <p className="alert alert--success">{t('ruleSaved', { version: savedVersion })}</p> : null}
        </div>
        <div role="alert" className="status">
          {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
        </div>
      </fieldset>
    </form>
  );
}
