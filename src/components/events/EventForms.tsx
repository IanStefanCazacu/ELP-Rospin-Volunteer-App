'use client';
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { ActionResult, EventSettingsDTO, EventUserOptionDTO, ImportanceTierDTO } from '../../contracts/index.ts';
import {
  createEventAction, setEventStatusAction, assignVolunteerAction, submitTimeAction,
  reviewTimeAction, awardManagerBonusAction, createTimedMultiplierAction,
} from '../../server/actions/index.ts';
import { checkWorkedTime, isoToLocalInput, submittableWindow, validTimeWindow } from '../../view-models/events.ts';
import { formatDateTime, pickLocalized } from '../../view-models/format.ts';
import { useErrorMessage } from '../useErrorMessage.ts';

/** Each retry of an unchanged failed request keeps its key; an intentional new award gets a new key. */
export function useEventMutation() {
  const t = useTranslations('events');
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const request = useRef<{ payload: string; id: string } | null>(null);
  function run(action: (input: unknown) => Promise<ActionResult<unknown>>, input: Record<string, unknown>, keyed = false, onSuccess?: (data: unknown) => void) {
    setError(''); setSaved(false);
    const payload = JSON.stringify(input);
    if (!request.current || request.current.payload !== payload) request.current = { payload, id: crypto.randomUUID() };
    startTransition(async () => {
      try {
        const result = await action(keyed ? { ...input, requestId: request.current!.id } : input);
        if (result.ok) {
          request.current = null;
          setSaved(true); router.refresh(); onSuccess?.(result.data);
        } else setError(errorMessage(result.code));
      } catch { setError(errorMessage('TEMPORARY_FAILURE')); }
    });
  }
  return { pending, run, invalid: (message?: string) => { setSaved(false); setError(message ?? t('windowInvalid')); }, feedback: <>
    <div role="status" aria-live="polite">{saved && <p className="alert alert--success">{t('saved')}</p>}</div>
    <div role="alert">{error && <p className="alert alert--error">{error}</p>}</div>
  </> };
}

export function EventField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}</div>;
}
export function ReasonField() {
  const t = useTranslations('events'); const id = useId();
  return <div className="field"><label htmlFor={id}>{t('reason')}</label><p className="field__hint" id={`${id}-hint`}>{t('reasonHint')}</p><textarea id={id} name="reason" minLength={3} maxLength={500} required aria-describedby={`${id}-hint`} /></div>;
}
export function TimeWindowFields() {
  const t = useTranslations('events');
  return <><p className="field__hint">{t('timeZone')}</p><div className="grid">
    <EventField label={t('startsAt')}>{(id) => <input id={id} name="startsAt" type="datetime-local" required />}</EventField>
    <EventField label={t('endsAt')}>{(id) => <input id={id} name="endsAt" type="datetime-local" required />}</EventField>
  </div></>;
}
function windowFrom(form: FormData, noFuture = false) { return validTimeWindow(String(form.get('startsAt')), String(form.get('endsAt')), noFuture); }

export function CreateEventForm() {
  const t = useTranslations('events'); const tc = useTranslations('common');
  const mutation = useEventMutation(); const router = useRouter();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const window = windowFrom(f);
    if (!window) { mutation.invalid(); return; }
    mutation.run(createEventAction, { title: f.get('title'), description: f.get('description'), branch: f.get('branch') || null, ...window }, false, (data) => {
      const event = data as { id?: string }; if (event.id) router.push(`/events/${event.id}?new=1`);
    });
  }
  return <form onSubmit={submit} className="stack" data-testid="create-event-form">
    <EventField label={t('eventTitle')}>{(id) => <input id={id} name="title" type="text" minLength={3} maxLength={120} required />}</EventField>
    <EventField label={t('description')}>{(id) => <textarea id={id} name="description" maxLength={2000} />}</EventField>
    <EventField label={t('branch')}>{(id) => <select id={id} name="branch" defaultValue=""><option value="">{t('allBranches')}</option><option value="BUCURESTI">București</option><option value="CLUJ_NAPOCA">Cluj-Napoca</option><option value="TIMISOARA">Timișoara</option><option value="PITESTI">Pitești</option><option value="BUZAU">Buzău</option></select>}</EventField>
    <TimeWindowFields />
    <button className="button--primary" disabled={mutation.pending}>{mutation.pending ? tc('working') : t('create')}</button>{mutation.feedback}
  </form>;
}
/**
 * Volunteer: submit time already worked during the event. The fields start filled in with a valid
 * range and are limited to it (event start → now, or the event end), and every refusal says why.
 */
export function SubmitTimeForm({ assignmentId, eventStartsAt, eventEndsAt }: { assignmentId: string; eventStartsAt: string; eventEndsAt: string }) {
  const t = useTranslations('events'); const locale = useLocale(); const m = useEventMutation(); const errorMessage = useErrorMessage();
  const startId = useId(); const endId = useId();
  // Computed after mount: "now" belongs to the volunteer's device, not the server render.
  const [range, setRange] = useState<ReturnType<typeof submittableWindow> | 'pending'>('pending');
  useEffect(() => {
    const update = () => setRange(submittableWindow(eventStartsAt, eventEndsAt));
    update();
    const id = window.setInterval(update, 60_000);
    return () => window.clearInterval(id);
  }, [eventStartsAt, eventEndsAt]);
  if (range === 'pending') return <p className="muted small">{t('timeZone')}</p>;
  if (range === null) return <p className="alert" data-testid="worked-not-started">{t('workedNotStarted')}</p>;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const check = checkWorkedTime(String(f.get('startsAt')), String(f.get('endsAt')), eventStartsAt, eventEndsAt);
    if (!check.ok) { m.invalid(check.problem === 'INVALID' ? undefined : errorMessage(check.problem)); return; }
    m.run(submitTimeAction, { assignmentId, ...check.window }, true);
  }
  const min = isoToLocalInput(range.min); const max = isoToLocalInput(range.max);
  return <form onSubmit={submit} data-testid="submit-time-form" className="stack" noValidate>
    <p className="muted">{t('workedNote')}</p>
    <p className="field__hint" data-testid="worked-window">{t('workedWindow', { start: formatDateTime(new Date(range.min).toISOString(), locale), end: formatDateTime(new Date(range.max).toISOString(), locale) })}</p>
    <p className="field__hint">{t('timeZone')}</p>
    <div className="grid">
      <div className="field"><label htmlFor={startId}>{t('startsAt')}</label>
        <input id={startId} name="startsAt" type="datetime-local" required min={min} max={max} defaultValue={isoToLocalInput(range.defaultStart)} /></div>
      <div className="field"><label htmlFor={endId}>{t('endsAt')}</label>
        <input id={endId} name="endsAt" type="datetime-local" required min={min} max={max} defaultValue={isoToLocalInput(range.defaultEnd)} /></div>
    </div>
    <button disabled={m.pending}>{t('submitTime')}</button>{m.feedback}
  </form>;
}
export function ReviewTimeForm({ timeEntryId }: { timeEntryId: string }) {
  const t = useTranslations('events'); const m = useEventMutation();
  return <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null; m.run(reviewTimeAction, { timeEntryId, decision: submitter?.value ?? 'APPROVED', reason: f.get('reason') }); }} data-testid="review-time-form">
    <ReasonField /><div className="button-row"><button name="decision" value="APPROVED" disabled={m.pending}>{t('approve')}</button><button name="decision" value="REJECTED" disabled={m.pending}>{t('reject')}</button></div>{m.feedback}
  </form>;
}
export function BonusForm({ assignmentId, settings }: { assignmentId: string; settings: EventSettingsDTO }) {
  const t = useTranslations('events'); const m = useEventMutation();
  return <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); m.run(awardManagerBonusAction, { assignmentId, points: Number(f.get('points')), reason: f.get('reason') }, true); }} data-testid="bonus-form">
    <p className="muted small">{t('bonusLimits', { single: settings.maxBonusPoints, daily: settings.managerDailyBonusCap })}</p>
    <EventField label={t('bonusPoints')}>{(id) => <input id={id} name="points" type="number" min={1} max={settings.maxBonusPoints} step={1} required />}</EventField><ReasonField /><button disabled={m.pending}>{t('bonusSubmit')}</button>{m.feedback}
  </form>;
}
export function MultiplierForm({ assignmentId, settings }: { assignmentId: string; settings: EventSettingsDTO }) {
  const t = useTranslations('events'); const m = useEventMutation();
  return <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const window = windowFrom(f); if (!window) { m.invalid(); return; } m.run(createTimedMultiplierAction, { assignmentId, ...window, multiplierBps: Math.round(Number(f.get('factor')) * 10000), reason: f.get('reason') }, true); }} data-testid="multiplier-form">
    <p className="muted">{t('multiplierNote')}</p><p className="muted small">{t('multiplierLimits', { factor: settings.maxMultiplierBps / 10000, hours: settings.maxMultiplierHours })}</p>
    <TimeWindowFields /><EventField label={t('multiplierFactor')}>{(id) => <input id={id} name="factor" type="number" min={1.0001} max={settings.maxMultiplierBps / 10000} step={0.0001} required />}</EventField>
    <ReasonField /><button disabled={m.pending}>{t('multiplierSubmit')}</button>{m.feedback}
  </form>;
}
export function CloseEventForm({ eventId }: { eventId: string }) {
  const t = useTranslations('events'); const m = useEventMutation();
  return <div><p className="muted">{t('closeNote')}</p><div className="button-row"><button disabled={m.pending} onClick={() => m.run(setEventStatusAction, { eventId, status: 'COMPLETED' })}>{t('complete')}</button><button disabled={m.pending} onClick={() => m.run(setEventStatusAction, { eventId, status: 'CANCELLED' })}>{t('cancel')}</button></div>{m.feedback}</div>;
}
