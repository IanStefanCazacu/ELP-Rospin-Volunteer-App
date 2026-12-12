import type { Metadata } from 'next';
import Link from 'next/link';
import { getEventDetail, listEventVolunteerOptions } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { AssignVolunteerForm, BonusForm, CloseEventForm, MultiplierForm, ReviewTimeForm, SubmitTimeForm } from '../../../../components/events/EventForms.tsx';
import { AddVolunteerForm, IssueCodeButton } from '../../../../components/events/VolunteerForms.tsx';
import { formatDateTime, formatSignedPoints, pickLocalized } from '../../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> { const { t } = await getT(); return { title: t('events.title') }; }
export default async function EventDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params; const isNew = (await searchParams).new === '1'; const { t, locale } = await getT(); const result = await load(() => getEventDetail(id));
  if (!result.ok) { redirectForSessionCode(result.code); return <ErrorState code={result.code} t={t} retryHref={`/events/${encodeURIComponent(id)}`} />; }
  const event = result.data; const open = event.status === 'SCHEDULED';
  const options = event.canManage && open ? await load(() => listEventVolunteerOptions(id)) : null;
  return <div className="stack" data-testid="event-detail">
    <Link href="/events">← {t('events.title')}</Link><h1>{event.title}</h1><span className="tag">{t(`events.${event.status}`)}</span>
    {event.description && <p style={{ whiteSpace: 'pre-wrap' }}>{event.description}</p>}
    <dl className="details"><dt>{t('events.manager')}</dt><dd>{event.managerName}</dd><dt>{t('events.startsAt')}</dt><dd>{formatDateTime(event.startsAt, locale)}</dd><dt>{t('events.endsAt')}</dt><dd>{formatDateTime(event.endsAt, locale)}</dd></dl>
    <p className="muted small">{t('events.timeZone')}</p><p className="alert alert--info">{t('events.limitNote')}</p>
    {event.canManage && open && isNew && <p className="alert alert--success" role="status">{t('events.newEventVolunteers')}</p>}
    {event.canManage && open && <section className="card stack" data-testid="add-volunteer-section"><details open={isNew}><summary>{t('events.addVolunteer')}</summary><AddVolunteerForm eventId={id} tiers={event.tiers} /></details></section>}
    {event.canManage && open && <section className="card stack"><h2>{t('events.assign')}</h2>{options && !options.ok ? <ErrorState code={options.code} t={t} headingLevel={2} /> : options?.ok && options.data.length > 0 ? <AssignVolunteerForm eventId={id} users={options.data} tiers={event.tiers} /> : <p>{t('events.volunteerUnavailable')}</p>}</section>}
    <section className="stack" aria-labelledby="volunteers-heading"><h2 id="volunteers-heading">{t('events.assignments')}</h2><p className="muted small">{t('events.privateList')}</p>
      {event.assignments.length === 0 && <p>{t('events.noAssignments')}</p>}
      {event.assignments.map((a) => <article key={a.id} className="card stack" data-testid="event-assignment">
        <h3>{a.userName}</h3>
        {a.contact && <p className="small" data-testid="volunteer-contact">{t('events.contactEmail', { email: a.contact.email })}{a.contact.phone ? <> · {t('events.contactPhone', { phone: a.contact.phone })}</> : null}</p>}
        {a.canIssueCode && open && <details><summary>{t('events.issueCode')}</summary><IssueCodeButton userId={a.userId} name={a.userName} /></details>}
        <p>{t('events.tierRate', { tier: pickLocalized(a.tier, 'label', locale), multiplier: a.tier.multiplierBps / 10000 })}</p>
        {a.isViewer && open && <details><summary>{t('events.workedTime')}</summary><SubmitTimeForm assignmentId={a.id} /></details>}
        <h3>{t('events.timeHistory')}</h3>
        {a.timeEntries.length === 0 ? <p className="muted">{t('events.noTime')}</p> : <ul className="plain-list">{a.timeEntries.map((entry) => <li key={entry.id} className="event-entry" data-testid="time-entry">
          <p>{t('events.schedule', { start: formatDateTime(entry.startsAt, locale), end: formatDateTime(entry.endsAt, locale) })}</p><p><span className="tag">{t(`events.${entry.status}`)}</span> · {t('events.minutes', { value: entry.minutes })} · {t('events.points', { value: entry.points })}</p>
          <p className="muted small">{t('events.scoringSnapshot', { rate: entry.pointsPerHour, importance: entry.importanceBps / 10000 })}</p>
          {entry.reviewReason && <p className="small">{t('events.reviewReason', { reason: entry.reviewReason })}</p>}
          {event.canManage && entry.status === 'PENDING' && <details><summary>{t('events.review')}</summary><ReviewTimeForm timeEntryId={entry.id} /></details>}
        </li>)}</ul>}
        {event.canManage && event.status !== 'CANCELLED' && <div className="grid"><details><summary>{t('events.bonus')}</summary><BonusForm assignmentId={a.id} settings={event.settings} /></details>{open && <details><summary>{t('events.multiplier')}</summary><MultiplierForm assignmentId={a.id} settings={event.settings} /></details>}</div>}
        <details><summary>{t('events.bonuses')}</summary>{a.bonuses.length === 0 ? <p>{t('events.none')}</p> : <ul>{a.bonuses.map((b) => <li key={b.id}>{t('events.points', { value: formatSignedPoints(b.points, locale) })} · {b.reason} · {formatDateTime(b.createdAt, locale)}</li>)}</ul>}</details>
        <details><summary>{t('events.multipliers')}</summary>{a.multipliers.length === 0 ? <p>{t('events.none')}</p> : <ul>{a.multipliers.map((m) => <li key={m.id}>×{m.multiplierBps / 10000} · {t('events.schedule', { start: formatDateTime(m.startsAt, locale), end: formatDateTime(m.endsAt, locale) })} · {m.reason}</li>)}</ul>}</details>
      </article>)}
    </section>
    {event.canManage && open && <section className="card stack"><h2>{t('events.close')}</h2><CloseEventForm eventId={id} /></section>}
  </div>;
}
