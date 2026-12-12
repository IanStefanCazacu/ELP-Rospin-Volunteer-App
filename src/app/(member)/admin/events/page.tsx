import type { Metadata } from 'next';
import Link from 'next/link';
import { getEventAdmin } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { EventSettingsForm, GrantEventManagerForm, ImportanceTierForm } from '../../../../components/events/EventAdminForms.tsx';
import { pickLocalized } from '../../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> { const { t } = await getT(); return { title: t('events.adminHeading') }; }
export default async function EventAdminPage() {
  const { t, locale } = await getT(); const result = await load(getEventAdmin);
  if (!result.ok) { redirectForSessionCode(result.code); return <ErrorState code={result.code} t={t} retryHref="/admin/events" />; }
  const data = result.data;
  return <div className="stack"><Link href="/admin">← {t('admin.title')}</Link><h1>{t('events.adminHeading')}</h1><p className="muted">{t('events.adminIntro')}</p>
    <section className="card stack"><h2>{t('events.adminHeading')}</h2><EventSettingsForm key={JSON.stringify(data.settings)} settings={data.settings} /></section>
    <section className="card stack"><h2>{t('events.roleHeading')}</h2><p>{t('events.roleIntro')}</p><GrantEventManagerForm users={data.users} /></section>
    <section className="card stack"><h2>{t('events.tiersHeading')}</h2>{data.tiers.map((tier) => <details key={`${tier.id}:${tier.version}`}><summary>{pickLocalized(tier, 'label', locale)} · ×{tier.multiplierBps / 10000}{!tier.enabled ? ` · ${t('events.tierDisabled')}` : ''}</summary><ImportanceTierForm tier={tier} /></details>)}<details><summary>{t('events.tierNew')}</summary><ImportanceTierForm /></details></section>
  </div>;
}
