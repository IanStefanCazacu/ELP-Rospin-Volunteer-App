'use client';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { completeOnboardingAction } from '../server/actions/index.ts';
import type { DomainErrorCode } from '../contracts/index.ts';
import { useErrorMessage } from './useErrorMessage.ts';

/** Birth-date form. The server validates the date and decides ACTIVE vs BLOCKED_CONSENT. */
export function OnboardingForm({ max }: { max: string }) {
  const t = useTranslations('onboarding');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<'required' | 'invalid' | null>(null);
  const [formError, setFormError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    if (!value) {
      setFieldError('required');
      inputRef.current?.focus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > max) {
      setFieldError('invalid');
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    startTransition(async () => {
      const res = await completeOnboardingAction({ birthDate: value });
      if (res.ok) {
        if (res.data.onboardingStatus === 'ACTIVE') router.replace('/dashboard');
        else router.refresh();
        return;
      }
      if (res.code === 'VALIDATION_FAILED') {
        setFieldError('invalid');
        inputRef.current?.focus();
      } else if (res.code === 'UNAUTHENTICATED') {
        router.replace('/sign-in');
      } else {
        setFormError(res.code);
      }
    });
  }

  const describedBy = ['birth-date-hint', fieldError ? 'birth-date-error' : null].filter(Boolean).join(' ');
  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="birth-date">{t('birthDate')}</label>
        <p id="birth-date-hint" className="field__hint">{t('birthDateHint')}</p>
        <input
          ref={inputRef}
          id="birth-date"
          name="birthDate"
          type="date"
          required
          max={max}
          min="1900-01-01"
          autoComplete="bday"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy}
        />
        {fieldError ? <p id="birth-date-error" className="field__error">{t(fieldError)}</p> : null}
      </div>
      <div role="alert" className="status">
        {formError ? <p className="alert alert--error">{errorMessage(formError)}</p> : null}
      </div>
      <button type="submit" className="button--primary" disabled={pending} aria-disabled={pending}>
        {pending ? tc('working') : t('submit')}
      </button>
    </form>
  );
}
