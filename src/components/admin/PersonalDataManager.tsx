'use client';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  firstPersonalDataError, type PersonalDataDTO, type PersonalDataField, type PersonalDataRowDTO,
} from '../../contracts/personal-data.ts';
import { getPersonalDataAction, savePersonalDataAction } from '../../server/actions/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { PersonalDataFields, personalDataFromForm } from '../PersonalDataFields.tsx';

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('ro');
const BRANCH_LABELS: Record<string, string> = {
  BUCURESTI: 'București', CLUJ_NAPOCA: 'Cluj-Napoca', TIMISOARA: 'Timișoara', PITESTI: 'Pitești', BUZAU: 'Buzău',
};

/**
 * Admin: identity and payment details of manager-created accounts. The list shows masked values;
 * "Edit" loads one person's full details (that read is audited), and saving re-encrypts them.
 */
export function PersonalDataManager({ initialRows }: { initialRows: PersonalDataRowDTO[] }) {
  const t = useTranslations('personalData'); const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const searchId = useId();
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ row: PersonalDataRowDTO; values: PersonalDataDTO | null } | null>(null);
  const [invalidField, setInvalidField] = useState<PersonalDataField | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [pending, startTransition] = useTransition();

  const q = fold(query.trim());
  const visible = q ? rows.filter((r) => fold(r.name).includes(q)) : rows;

  function open(row: PersonalDataRowDTO) {
    setError(''); setStatus(''); setInvalidField(null);
    startTransition(async () => {
      const r = await getPersonalDataAction({ userId: row.userId });
      if (r.ok) setEditing({ row, values: r.data });
      else setError(errorMessage(r.code));
    });
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = e.currentTarget;
    const values = personalDataFromForm(new FormData(form));
    const problem = firstPersonalDataError(values);
    setInvalidField(problem?.field ?? null);
    if (problem) {
      setError(t(`errors.${problem.key}`));
      (form.elements.namedItem(problem.field) as HTMLInputElement | null)?.focus();
      return;
    }
    setError('');
    startTransition(async () => {
      const r = await savePersonalDataAction({ userId: editing.row.userId, ...values });
      if (!r.ok) { setError(errorMessage(r.code)); if (r.code === 'CNP_BIRTH_DATE_MISMATCH' || r.code === 'PERSONAL_ID_IN_USE') setInvalidField('cnp'); return; }
      setRows((all) => all.map((x) => (x.userId === r.data.userId ? r.data : x)));
      setStatus(t('saved', { name: r.data.name }));
      setEditing(null);
    });
  }

  if (rows.length === 0) return <p>{t('none')}</p>;
  return (
    <div className="stack" data-testid="personal-data-admin">
      <div className="field">
        <label htmlFor={searchId}>{t('search')}</label>
        <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" data-testid="personal-data-search" />
        <p className="muted small" aria-live="polite">{tc('searchMatches', { count: visible.length })}</p>
      </div>
      <div role="status" aria-live="polite">{status && <p className="alert alert--success">{status}</p>}</div>
      {!editing && <div role="alert">{error && <p className="alert alert--error">{error}</p>}</div>}

      {editing && (
        <form className="card stack personal-data-edit" onSubmit={save} noValidate data-testid="personal-data-form"
          aria-label={t('editing', { name: editing.row.name })}>
          <h3>{t('editing', { name: editing.row.name })}</h3>
          <PersonalDataFields key={editing.row.userId} initial={editing.values} invalid={invalidField} />
          <div className="row">
            <button className="button--primary" disabled={pending}>{pending ? tc('working') : t('save')}</button>
            <button type="button" onClick={() => { setEditing(null); setError(''); }} disabled={pending}>{t('cancel')}</button>
          </div>
          <div role="alert">{error && <p className="alert alert--error">{error}</p>}</div>
        </form>
      )}

      <ul className="personal-data-list" data-testid="personal-data-list">
        {visible.map((r) => (
          <li key={r.userId} className="personal-data-list__item" data-testid="personal-data-row">
            <div className="personal-data-list__who">
              <strong>{r.name}</strong>
              {r.branch && <span className="muted small"> · {BRANCH_LABELS[r.branch] ?? r.branch}</span>}
              <span className={r.complete ? 'tag tag--ok' : 'tag tag--missing'}>{r.complete ? t('complete') : t('missing')}</span>
            </div>
            {r.complete && (
              <dl className="personal-data-list__values">
                <div><dt>{t('cnp')}</dt><dd><code>{r.cnpMasked}</code></dd></div>
                <div><dt>{t('idCardShort')}</dt><dd><code>{r.idCardMasked}</code></dd></div>
                <div><dt>{t('iban')}</dt><dd><code>{r.ibanMasked}</code></dd></div>
              </dl>
            )}
            <button type="button" onClick={() => open(r)} disabled={pending}
              aria-label={r.complete ? t('editNamed', { name: r.name }) : t('addNamed', { name: r.name })}>
              {r.complete ? t('edit') : t('add')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
