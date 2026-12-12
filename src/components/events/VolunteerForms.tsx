'use client';
import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { AddedVolunteerDTO, ImportanceTierDTO, SignInCodeDTO } from '../../contracts/index.ts';
import { addVolunteerAction, issueSignInCodeAction } from '../../server/actions/index.ts';
import { formatDateTime, pickLocalized } from '../../view-models/format.ts';
import { EventField, useEventMutation } from './EventForms.tsx';

const BRANCHES = [
  ['BUCURESTI', 'București'], ['CLUJ_NAPOCA', 'Cluj-Napoca'], ['TIMISOARA', 'Timișoara'], ['PITESTI', 'Pitești'], ['BUZAU', 'Buzău'],
] as const;

/** The one-time code, shown once, large and copyable. */
function CodeCard({ name, code }: { name: string; code: SignInCodeDTO }) {
  const t = useTranslations('events'); const tc = useTranslations('common'); const locale = useLocale();
  const [copied, setCopied] = useState(false);
  return <div className="alert alert--success stack" data-testid="sign-in-code-card">
    <p>{t('codeFor', { name })}</p>
    <p className="sign-in-code" data-testid="sign-in-code">{code.code}</p>
    <p className="small">{t('codeExpires', { date: formatDateTime(code.expiresAt, locale) })}</p>
    <button type="button" onClick={() => { void navigator.clipboard?.writeText(code.code).then(() => setCopied(true)); }}>
      {tc('copy')}
    </button>
    <p role="status" className="small">{copied ? t('codeCopied') : ''}</p>
  </div>;
}

/** Manager: create a volunteer account (+ first code) and add it to this event. */
export function AddVolunteerForm({ eventId, tiers }: { eventId: string; tiers: ImportanceTierDTO[] }) {
  const t = useTranslations('events'); const tc = useTranslations('common'); const locale = useLocale();
  const m = useEventMutation();
  const [added, setAdded] = useState<AddedVolunteerDTO | null>(null);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    setAdded(null);
    m.run(addVolunteerAction, {
      eventId, tierId: f.get('tierId') || undefined, name: f.get('name'), email: f.get('email'),
      phone: f.get('phone'), branch: f.get('branch'), birthDate: f.get('birthDate'),
    }, false, (data) => { setAdded(data as AddedVolunteerDTO); form.reset(); });
  }
  const today = new Date().toISOString().slice(0, 10);
  return <div className="stack">
    <form onSubmit={submit} className="stack" data-testid="add-volunteer-form">
      <p className="muted small">{t('addVolunteerIntro')}</p>
      <div className="grid">
        <EventField label={t('volunteerName')}>{(id) => <input id={id} name="name" type="text" autoComplete="off" minLength={2} maxLength={120} required />}</EventField>
        <EventField label={t('volunteerEmail')}>{(id) => <input id={id} name="email" type="email" autoComplete="off" maxLength={254} required />}</EventField>
        <EventField label={t('volunteerPhone')}>{(id) => <input id={id} name="phone" type="tel" autoComplete="off" inputMode="tel" maxLength={25} pattern="[+]?[0-9 ().\/\-]{7,25}" required />}</EventField>
        <EventField label={t('volunteerBranch')}>{(id) => <select id={id} name="branch" required defaultValue=""><option value="">{t('choose')}</option>{BRANCHES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>}</EventField>
        <div className="field">
          <label htmlFor="add-volunteer-birth">{t('volunteerBirthDate')}</label>
          <p className="field__hint" id="add-volunteer-birth-hint">{t('volunteerBirthDateHint')}</p>
          <input id="add-volunteer-birth" name="birthDate" type="date" min="1900-01-01" max={today} required aria-describedby="add-volunteer-birth-hint" />
        </div>
        <EventField label={t('tier')}>{(id) => <select id={id} name="tierId" required defaultValue=""><option value="">{t('choose')}</option>{tiers.filter((v) => v.enabled).map((v) => <option key={v.id} value={v.id}>{pickLocalized(v, 'label', locale)} (×{v.multiplierBps / 10000})</option>)}</select>}</EventField>
      </div>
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
