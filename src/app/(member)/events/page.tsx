import type { Metadata } from 'next';
import Link from 'next/link';
import { getEventsPage } from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { CreateEventForm } from '../../../components/events/EventForms.tsx';
import { formatDateTime, pickLocalized } from '../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> { const { t } = await getT(); return { title: t('events.title') }; }
export default async function EventsPage() {
  const { t, locale } = await getT(); const result = await load(getEventsPage);
  if (!result.ok) { redirectForSessionCode(result.code); return <ErrorState code={result.code} t={t} retryHref="/events" />; }
  const data = result.data;
  return <div className="stack">
    <h1>{t('events.title')}</h1>
    {data.canCreate && <section className="card stack"><h2>{t('events.create')}</h2><CreateEventForm /></section>}
    {data.ownAssignments.length > 0 && <section className="card stack" data-testid="current-events"><h2>{t('events.myAssignments')}</h2><ul className="plain-list">{data.ownAssignments.map((a) => <li key={a.id}>
      <Link href={`/events/${a.eventId}`}>{a.eventTitle}</Link>{a.live && <> <span className="tag tag--live">{t('events.liveNow')}</span></>}
      <p className="muted small">{t('events.schedule', { start: formatDateTime(a.startsAt, locale), end: formatDateTime(a.endsAt, locale) })} · {t('events.tierRate', { tier: pickLocalized(a.tier, 'label', locale), multiplier: a.tier.multiplierBps / 10000 })}</p>
    </li>)}</ul></section>}
    {data.events.length === 0 ? <p>{t('events.empty')}</p> : <div className="grid">{data.events.map((event) => <article className="card stack" key={event.id}>
      <h2><Link href={`/events/${event.id}`}>{event.title}</Link></h2><span className="tag">{t(`events.${event.status}`)}</span><p>{t('events.schedule', { start: formatDateTime(event.startsAt, locale), end: formatDateTime(event.endsAt, locale) })}</p><p className="muted">{t('events.manager')}: {event.managerName}</p>
    </article>)}</div>}
  </div>;
}
