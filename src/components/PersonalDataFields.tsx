'use client';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import {
  formatIban, formatIdCard, type PersonalDataField, type PersonalDataValues,
} from '../contracts/personal-data.ts';

const LIMITS: Record<PersonalDataField, number> = { cnp: 20, idCard: 20, address: 300, iban: 42 };

/**
 * CNP, ID card, address and IBAN inputs (one fieldset), used when a manager creates an account and
 * when an admin edits the details. The field named in `invalid` is marked for screen readers.
 */
export function PersonalDataFields({ initial, invalid }: { initial?: PersonalDataValues | null; invalid?: PersonalDataField | null }) {
  const t = useTranslations('personalData');
  const base = useId();
  const input = (field: PersonalDataField, props: Record<string, unknown>, value?: string) => {
    const id = `${base}-${field}`;
    return (
      <div className="field" key={field}>
        <label htmlFor={id}>{t(field)}</label>
        <p className="field__hint" id={`${id}-hint`}>{t(`${field}Hint`)}</p>
        <input id={id} name={field} type="text" required maxLength={LIMITS[field]} autoComplete="off" spellCheck={false}
          defaultValue={value} aria-describedby={`${id}-hint`} aria-invalid={invalid === field || undefined} {...props} />
      </div>
    );
  };
  return (
    <fieldset className="personal-data-fields stack" data-testid="personal-data-fields">
      <legend>{t('legend')}</legend>
      <p className="muted small">{t('note')}</p>
      <div className="grid">
        {input('cnp', { inputMode: 'numeric', pattern: '[0-9 ]{13,20}' }, initial?.cnp)}
        {input('idCard', { autoCapitalize: 'characters' }, initial ? formatIdCard(initial.idCard) : undefined)}
        {input('iban', { autoCapitalize: 'characters' }, initial ? formatIban(initial.iban) : undefined)}
        {input('address', { autoComplete: 'off' }, initial?.address)}
      </div>
    </fieldset>
  );
}

/** Reads the four fields from a submitted form. */
export function personalDataFromForm(f: FormData): Record<PersonalDataField, string> {
  return {
    cnp: String(f.get('cnp') ?? ''), idCard: String(f.get('idCard') ?? ''),
    address: String(f.get('address') ?? ''), iban: String(f.get('iban') ?? ''),
  };
}
