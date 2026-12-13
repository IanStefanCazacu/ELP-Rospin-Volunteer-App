'use client';
import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';

export interface SearchSelectOption { value: string; label: string; disabled?: boolean }

/** Case- and diacritic-insensitive matching ("stefan" finds "Ștefan"). */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('ro');

/**
 * A search box plus a dropdown of the matching options. The selection is always one of the options
 * shown, or empty: a search that leaves exactly one match selects it; a search that hides the
 * selected option clears it. It is never kept on a hidden option, so the dropdown can never show
 * one person while the form acts on another. Nothing is preselected.
 */
export function SearchSelect({ label, searchLabel, options, value, onChange, testId }: {
  label: string;
  searchLabel: string;
  options: SearchSelectOption[];
  value: string;
  onChange: (value: string) => void;
  testId?: string;
}) {
  const t = useTranslations('common');
  const id = useId();
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const shown = q ? options.filter((o) => fold(o.label).includes(q) || fold(o.value).includes(q)) : options;

  useEffect(() => {
    if (value && shown.some((o) => o.value === value)) return; // the selection is visible: keep it
    const enabled = shown.filter((o) => !o.disabled);
    const next = q && enabled.length === 1 ? enabled[0].value : ''; // a search with one match selects it
    if (next !== value) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, value]);

  return (
    <div className="search-select stack" data-testid={testId}>
      <div className="field">
        <label htmlFor={`${id}-search`}>{searchLabel}</label>
        <input id={`${id}-search`} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          autoComplete="off" maxLength={100} aria-controls={`${id}-select`} />
        <p role="status" aria-live="polite" className="small muted">{q ? t('searchMatches', { count: shown.length }) : ''}</p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-select`}>{label}</label>
        <select id={`${id}-select`} value={value} onChange={(e) => onChange(e.target.value)} required>
          <option value="">{t('choose')}</option>
          {shown.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
      </div>
    </div>
  );
}
