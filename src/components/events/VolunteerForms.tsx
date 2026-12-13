'use client';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { AddedVolunteerDTO, EventUserOptionDTO, ImportanceTierDTO, SignInCodeDTO } from '../../contracts/index.ts';
import { addVolunteerAction, assignVolunteerAction, issueSignInCodeAction, searchEventVolunteersAction } from '../../server/actions/index.ts';
import { useErrorMessage } from '../useErrorMessage.ts';
import { pickLocalized } from '../../view-models/format.ts';
import { EventField, useEventMutation } from './EventForms.tsx';
import { PersonalDataFields, personalDataFromForm } from '../PersonalDataFields.tsx';
import { firstPersonalDataError, type PersonalDataField } from '../../contracts/personal-data.ts';

const BRANCHES = [
  ['BUCURESTI', 'București'], ['CLUJ_NAPOCA', 'Cluj-Napoca'], ['TIMISOARA', 'Timișoara'], ['PITESTI', 'Pitești'], ['BUZAU', 'Buzău'],
] as const;

/** The volunteer's personal code, shown once, large and copyable. */
function CodeCard({ name, code }: { name: string; code: SignInCodeDTO }) {
  const t = useTranslations('events'); const tc = useTranslations('common');
  const [copied, setCopied] = useState(false);
  return <div className="alert alert--success stack" data-testid="sign-in-code-card">
    <p>{t('codeFor', { name })}</p>
    <p className="sign-in-code" data-testid="sign-in-code">{code.code}</p>
    <p className="small">{t('codeReusable')}</p>
    <button type="button" onClick={() => { void navigator.clipboard?.writeText(code.code).then(() => setCopied(true)); }}>
      {tc('copy')}
    </button>
    <p role="status" className="small">{copied ? t('codeCopied') : ''}</p>
  </div>;
}

/** Manager: create a volunteer account (+ personal code) and add it to this event. */
export function AddVolunteerForm({ eventId }: { eventId: string }) {
  const t = useTranslations('events'); const tc = useTranslations('common');
  const m = useEventMutation();
  const [added, setAdded] = useState<AddedVolunteerDTO | null>(null);
  const tp = useTranslations('personalData');
  const [invalidField, setInvalidField] = useState<PersonalDataField | null>(null);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    setAdded(null);
    const personal = personalDataFromForm(f);
    const problem = firstPersonalDataError(personal, String(f.get('birthDate') ?? ''));
    setInvalidField(problem?.field ?? null);
    if (problem) {
      m.invalid(tp(`errors.${problem.key}`));
      (form.elements.namedItem(problem.field) as HTMLInputElement | null)?.focus();
      return;
    }
    m.run(addVolunteerAction, {
      eventId, name: f.get('name'), email: f.get('email'),
      phone: f.get('phone'), branch: f.get('branch'), birthDate: f.get('birthDate'), ...personal,
    }, false, (data) => { setAdded(data as AddedVolunteerDTO); form.reset(); });
  }
  const today = new Date().toISOString().slice(0, 10);
  return <div className="stack">
    <form onSubmit={submit} className="stack" data-testid="add-volunteer-form">
      <p className="muted small">{t('addVolunteerIntro')}</p>
      <div className="grid">
        <EventField label={t('volunteerName')}>{(id) => <input id={id} name="name" type="text" autoComplete="off" minLength={2} maxLength={120} required />}</EventField>
        <EventField label={t('volunteerEmail')}>{(id) => <input id={id} name="email" type="email" autoComplete="off" maxLength={254} required />}</EventField>
        <EventField label={t('volunteerPhone')}>{(id) => <input id={id} name="phone" type="tel" autoComplete="off" inputMode="tel" maxLength={25} pattern="\+?[0-9 \(\)\.\/\-]{7,25}" required />}</EventField>
        <EventField label={t('volunteerBranch')}>{(id) => <select id={id} name="branch" required defaultValue=""><option value="">{t('choose')}</option>{BRANCHES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>}</EventField>
        <div className="field">
          <label htmlFor="add-volunteer-birth">{t('volunteerBirthDate')}</label>
          <p className="field__hint" id="add-volunteer-birth-hint">{t('volunteerBirthDateHint')}</p>
          <input id="add-volunteer-birth" name="birthDate" type="date" min="1900-01-01" max={today} required aria-describedby="add-volunteer-birth-hint" />
        </div>
      </div>
      <PersonalDataFields invalid={invalidField} />
      <button className="button--primary" disabled={m.pending}>{m.pending ? tc('working') : t('addVolunteerSave')}</button>
      {m.feedback}
    </form>
    {added && <div className="stack" role="status" aria-live="polite">
      <p className={added.assigned ? 'alert alert--success' : 'alert'}>
        {added.assigned ? t('addedAssigned', { name: added.name })
          : added.onboardingStatus === 'BLOCKED_CONSENT' ? t('addedBlocked', { name: added.name })
          : t('addedNotAssigned', { name: added.name })}
      </p>
      <CodeCard name={added.name} code={added} />
    </div>}
  </div>;
}

/** Manager: replace a volunteer's code (earlier unused codes stop working). */
export function IssueCodeButton({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations('events'); const tc = useTranslations('common');
  const m = useEventMutation();
  const [code, setCode] = useState<SignInCodeDTO | null>(null);
  return <div className="stack">
    <p className="muted small">{t('issueCodeNote')}</p>
    <button type="button" disabled={m.pending} data-testid="issue-code"
      onClick={() => { setCode(null); m.run(issueSignInCodeAction, { userId }, false, (data) => setCode(data as SignInCodeDTO)); }}>
      {m.pending ? tc('working') : t('issueCode')}
    </button>
    {m.feedback}
    {code && <CodeCard name={name} code={code} />}
  </div>;
}

const branchLabel = (b: string | null) => BRANCHES.find(([v]) => v === b)?.[1] ?? null;

/** Manager: search existing accounts (name, or a full email address) and add them to this event. */
export function VolunteerSearch({ eventId }: { eventId: string }) {
  const t = useTranslations('events'); const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const messageRef = useRef(errorMessage);
  messageRef.current = errorMessage;
  const inputId = useId();
  const m = useEventMutation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<EventUserOptionDTO[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults(null); setError(''); return; }
    const ticket = ++latest.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchEventVolunteersAction({ eventId, query: q });
        if (ticket !== latest.current) return; // a newer search replaced this one
        if (res.ok) { setResults(res.data as EventUserOptionDTO[]); setError(''); } else { setResults(null); setError(messageRef.current(res.code)); }
      } catch { if (ticket === latest.current) setError(messageRef.current('TEMPORARY_FAILURE')); }
      finally { if (ticket === latest.current) setSearching(false); }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, eventId]);

  function add(user: EventUserOptionDTO) {
    setAdded(null);
    m.run(assignVolunteerAction, { eventId, userId: user.id }, false, () => {
      setAdded(user.name);
      setResults((r) => r?.filter((x) => x.id !== user.id) ?? null);
    });
  }

  return <div className="stack" data-testid="volunteer-search">
    <div className="field">
      <label htmlFor={inputId}>{t('searchExisting')}</label>
      <p className="field__hint" id={`${inputId}-hint`}>{t('searchExistingHint')}</p>
      <input id={inputId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
        maxLength={100} aria-describedby={`${inputId}-hint`} aria-controls={`${inputId}-results`} />
    </div>
    <div role="status" aria-live="polite" className="small muted">
      {searching ? tc('working') : results ? t('searchCount', { count: results.length }) : ''}
    </div>
    {error && <p role="alert" className="alert alert--error">{error}</p>}
    {results && results.length > 0 && <ul className="volunteer-results" id={`${inputId}-results`} data-testid="volunteer-search-results">
      {results.map((u) => <li key={u.id} className="volunteer-results__item">
        <span><strong>{u.name}</strong>{branchLabel(u.branch) && <span className="muted small"> · {branchLabel(u.branch)}</span>}</span>
        <button type="button" onClick={() => add(u)} disabled={m.pending} aria-label={t('addToEventNamed', { name: u.name })}>{t('addToEvent')}</button>
      </li>)}
    </ul>}
    {added && <p className="alert alert--success" role="status">{t('addedExisting', { name: added })}</p>}
    {m.feedback}
  </div>;
}

/** Manager, on a volunteer card: the importance tier sets how many points their worked time earns. */
export function TierForm({ eventId, userId, currentTierId, tiers }: { eventId: string; userId: string; currentTierId: string; tiers: ImportanceTierDTO[] }) {
  const t = useTranslations('events'); const locale = useLocale();
  const m = useEventMutation();
  const id = useId();
  const options = tiers.filter((v) => v.enabled || v.id === currentTierId);
  return <form className="tier-form" data-testid="tier-form" onSubmit={(e) => {
    e.preventDefault(); m.run(assignVolunteerAction, { eventId, userId, tierId: new FormData(e.currentTarget).get('tierId') });
  }}>
    <div className="field">
      <label htmlFor={id}>{t('tier')}</label>
      <p className="field__hint" id={`${id}-hint`}>{t('tierHint')}</p>
      <div className="tier-form__row">
        <select id={id} name="tierId" defaultValue={currentTierId} aria-describedby={`${id}-hint`}>
          {options.map((v) => <option key={v.id} value={v.id} disabled={!v.enabled}>{pickLocalized(v, 'label', locale)} (×{v.multiplierBps / 10000})</option>)}
        </select>
        <button disabled={m.pending}>{t('tierSave')}</button>
      </div>
    </div>
    {m.feedback}
  </form>;
}
