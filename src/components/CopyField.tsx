'use client';
import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

/** Read-only value with a copy button and polite live feedback (with a manual-copy fallback). */
export function CopyField({ label, value, testId }: { label: string; value: string; testId?: string }) {
  const t = useTranslations('common');
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      setStatus('failed');
    }
  }

  return (
    <div className="field" data-testid={testId}>
      <label htmlFor={id}>{label}</label>
      <div className="copy-field__row">
        <input ref={inputRef} id={id} type="text" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copy} aria-label={t('copyLabel', { field: label })}>{t('copy')}</button>
      </div>
      <p role="status" aria-live="polite" className={`field__hint status${status === 'failed' ? ' field__error' : ''}`}>
        {status === 'copied' ? t('copied', { field: label }) : status === 'failed' ? t('copyFailed') : ''}
      </p>
    </div>
  );
}
