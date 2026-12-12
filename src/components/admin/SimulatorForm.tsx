'use client';
import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { simulateActivityAction } from '../../server/actions/index.ts';
import { ID_PATTERN, type AwardResult, type DomainErrorCode } from '../../contracts/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { formatPoints, formatSignedPoints, pickLocalized } from '../../view-models/format.ts';

export function SimulatorForm({ targets, rules }: {
  targets: Array<{ id: string; name: string }>;
  rules: Array<{ code: string; label: string; enabled: boolean }>;
}) {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [targetUserId, setTarget] = useState('');
  const [ruleCode, setRule] = useState('');
  const [activityId, setActivityId] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<AwardResult | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);
    setError(null);
    const idOk = ID_PATTERN.test(activityId.trim());
    setInvalid(!idOk);
    if (!targetUserId || !ruleCode || !idOk) {
      if (!targetUserId || !ruleCode) setError('VALIDATION_FAILED');
      return;
    }
    startTransition(async () => {
      const res = await simulateActivityAction({ targetUserId, ruleCode, activityId: activityId.trim() });
      if (res.ok) {
        setResult(res.data);
        router.refresh();
      } else {
        setError(res.code);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="simulator-form">
      <div className="grid">
        <div className="field">
          <label htmlFor="sim-target">{t('simTarget')}</label>
          <select id="sim-target" required value={targetUserId} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{t('choose')}</option>
            {targets.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sim-rule">{t('simRule')}</label>
          <select id="sim-rule" required value={ruleCode} onChange={(e) => setRule(e.target.value)}>
            <option value="">{t('choose')}</option>
            {rules.map((r) => <option key={r.code} value={r.code} disabled={!r.enabled}>{r.label}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="sim-activity">{t('simActivityId')}</label>
        <p id="sim-activity-hint" className="field__hint">{t('simActivityIdHint')}</p>
        <input
          id="sim-activity"
          type="text"
          required
          maxLength={128}
          autoComplete="off"
          spellCheck={false}
          value={activityId}
          onChange={(e) => setActivityId(e.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby="sim-activity-hint"
        />
      </div>
      <button type="submit" className="button--primary" disabled={pending} aria-disabled={pending}>
        {pending ? tc('working') : t('simSubmit')}
      </button>
      <div role="status" aria-live="polite" className="status" data-testid="simulator-result">
        {result ? (
          <div className={`alert ${result.replayed ? 'alert--info' : 'alert--success'}`}>
            <p>
              {result.replayed
                ? t('simReplayed', { id: result.transactionId })
                : t('simAwarded', { points: formatSignedPoints(result.points, locale), id: result.transactionId })}
            </p>
            {result.newBadgeCodes.length > 0 ? <p>{t('simNewBadges', { list: result.newBadgeCodes.join(', ') })}</p> : null}
            {result.newCredentialPublicIds.length > 0 ? <p>{t('simNewCredentials', { list: result.newCredentialPublicIds.join(', ') })}</p> : null}
            <p>{t('simProgress', {
              balance: formatPoints(result.progress.balance, locale),
              number: result.progress.currentLevel.number,
              label: pickLocalized(result.progress.currentLevel, 'label', locale),
            })}</p>
          </div>
        ) : null}
      </div>
      <div role="alert" className="status">
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </form>
  );
}
