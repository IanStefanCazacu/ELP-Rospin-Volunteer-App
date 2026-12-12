'use client';
import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { reverseAwardAction } from '../../server/actions/index.ts';
import type { DomainErrorCode, ReversalResult } from '../../contracts/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { formatSignedPoints } from '../../view-models/format.ts';

export function ReversalForm({ awards }: { awards: Array<{ id: string; label: string; reversed: boolean }> }) {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [originalId, setOriginalId] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [result, setResult] = useState<ReversalResult | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);
    setError(null);
    const r = reason.trim();
    setReasonError(r.length < 3);
    if (!originalId) { setError('VALIDATION_FAILED'); return; }
    if (r.length < 3) return;
    startTransition(async () => {
      const res = await reverseAwardAction({ originalId, reason: r });
      if (res.ok) {
        setResult(res.data);
        setReason('');
        router.refresh();
      } else {
        setError(res.code);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="reversal-form">
      <div className="field">
        <label htmlFor="rev-award">{t('reversalAward')}</label>
        <select id="rev-award" required value={originalId} onChange={(e) => setOriginalId(e.target.value)}>
          <option value="">{t('choose')}</option>
          {awards.map((a) => <option key={a.id} value={a.id} disabled={a.reversed}>{a.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="rev-reason">{t('reversalReason')}</label>
        <p id="rev-reason-hint" className="field__hint">{t('reversalReasonHint')}</p>
        <textarea
          id="rev-reason"
          required
          minLength={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={reasonError || undefined}
          aria-describedby={reasonError ? 'rev-reason-hint rev-reason-error' : 'rev-reason-hint'}
        />
        {reasonError ? <p id="rev-reason-error" className="field__error">{t('reversalReasonShort')}</p> : null}
      </div>
      <button type="submit" className="button--primary" disabled={pending} aria-disabled={pending}>
        {pending ? tc('working') : t('reversalSubmit')}
      </button>
      <div role="status" aria-live="polite" className="status" data-testid="reversal-result">
        {result ? (
          <p className={`alert ${result.replayed ? 'alert--info' : 'alert--success'}`}>
            {result.replayed
              ? t('reversalReplayed', { id: result.correctionTransactionId })
              : t('reversalDone', { points: formatSignedPoints(result.points, locale), id: result.correctionTransactionId })}
          </p>
        ) : null}
      </div>
      <div role="alert" className="status">
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </form>
  );
}
