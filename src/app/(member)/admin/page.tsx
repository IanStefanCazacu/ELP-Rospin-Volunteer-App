import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getAccountStatus, listAdminBadges, listLevels, listPointRules, listRecentAwards, listSimulationTargets, listVolunteerPersonalData,
} from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { SimulatorForm } from '../../../components/admin/SimulatorForm.tsx';
import { RuleEditor } from '../../../components/admin/RuleEditor.tsx';
import { LevelsEditor } from '../../../components/admin/LevelsEditor.tsx';
import { ReversalForm } from '../../../components/admin/ReversalForm.tsx';
import { AdminSection } from '../../../components/admin/AdminSection.tsx';
import { BadgeManager } from '../../../components/admin/BadgeManager.tsx';
import { PersonalDataManager } from '../../../components/admin/PersonalDataManager.tsx';
import { formatDateTime, formatSignedPoints, pickLocalized } from '../../../view-models/format.ts';
import { toLevelDrafts } from '../../../view-models/levels.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('admin.title') };
}

/** ADMIN only. Every read and action is authorized by the services; hiding the UI is cosmetic. */
export default async function AdminPage() {
  const { locale, t } = await getT();
  const status = await load(getAccountStatus);
  if (!status.ok) {
    redirectForSessionCode(status.code);
    return <ErrorState code={status.code} t={t} retryHref="/admin" />;
  }
  if (!status.data || !status.data.isAdmin) return <ErrorState code="FORBIDDEN" t={t} />;

  const [targets, rules, levels, awards, adminBadges, personal] = await Promise.all([
    load(listSimulationTargets), load(listPointRules), load(listLevels), load(listRecentAwards), load(listAdminBadges),
    load(listVolunteerPersonalData),
  ]);

  return (
    <div className="stack">
      <h1>{t('admin.title')}</h1>
      <p className="muted">{t('admin.intro')}</p>
      <Link className="button" href="/admin/events">{t('events.adminHeading')}</Link>

      <div className="admin-sections">
      <AdminSection id="sim" title={t('admin.simHeading')} intro={t('admin.simIntro')}>
        {!targets.ok ? <ErrorState code={targets.code} t={t} headingLevel={2} />
          : !rules.ok ? <ErrorState code={rules.code} t={t} headingLevel={2} />
          : targets.data.length === 0 ? <p>{t('admin.simNoTargets')}</p>
          : (
            <SimulatorForm
              targets={targets.data.map((u) => ({ id: u.id, name: u.name }))}
              rules={rules.data.filter((r) => !r.pricingMode || r.pricingMode === 'FIXED').map((r) => ({
                code: r.code,
                label: `${pickLocalized(r, 'label', locale)} (${formatSignedPoints(r.points, locale)})`,
                enabled: r.enabled,
              }))}
            />
          )}
      </AdminSection>

      <AdminSection id="reversal" title={t('admin.reversalHeading')} intro={t('admin.reversalIntro')}>
        {!awards.ok ? <ErrorState code={awards.code} t={t} headingLevel={2} />
          : awards.data.length === 0 ? <p>{t('admin.reversalNone')}</p>
          : (
            <ReversalForm
              awards={awards.data.map((a) => ({
                id: a.id,
                reversed: a.reversed,
                label: t('admin.reversalOption', {
                  date: formatDateTime(a.createdAt, locale),
                  user: a.userName,
                  points: formatSignedPoints(a.points, locale),
                  activity: a.sourceId,
                }) + (a.reversed ? ` (${t('admin.reversedTag')})` : ''),
              }))}
            />
          )}
      </AdminSection>

      <AdminSection id="rules" title={t('admin.rulesHeading')} intro={t('admin.rulesNote')}>
        {!rules.ok ? <ErrorState code={rules.code} t={t} headingLevel={2} />
          : rules.data.length === 0 ? <p>{t('admin.noRules')}</p>
          : rules.data.filter((r) => !r.pricingMode || r.pricingMode === 'FIXED').map((r) => <RuleEditor key={`${r.code}:${r.version}`} rule={r} />)}
      </AdminSection>

      <AdminSection id="levels" title={t('admin.levelsHeading')} intro={t('admin.levelsIntro')}>
        {!levels.ok ? <ErrorState code={levels.code} t={t} headingLevel={2} />
          : <LevelsEditor key={levels.data.map((l) => `${l.number}:${l.threshold}`).join('|')} initial={toLevelDrafts(levels.data)} />}
      </AdminSection>

      <AdminSection
        id="admin-badges"
        title={locale === 'ro' ? 'Administrare Insigne & Distincții' : 'Badge & Achievement Management'}
        intro={locale === 'ro'
          ? 'Vizualizează toate insignele, creează distincții personalizate și acordă sau retrage insigne manuale.'
          : 'Inspect all badges, create custom awards, and grant or revoke manual user badges.'}
      >
        {!adminBadges.ok ? <ErrorState code={adminBadges.code} t={t} headingLevel={2} />
          : !targets.ok ? <ErrorState code={targets.code} t={t} headingLevel={2} />
          : (
            <BadgeManager
              initialBadges={adminBadges.data}
              users={targets.data.map((u) => ({ id: u.id, name: u.name }))}
              locale={locale}
            />
          )}
      </AdminSection>

      <AdminSection id="personal-data" title={t('personalData.heading')} intro={t('personalData.intro')}>
        {!personal.ok ? <ErrorState code={personal.code} t={t} headingLevel={2} />
          : <PersonalDataManager initialRows={personal.data} />}
      </AdminSection>
      </div>
    </div>
  );
}
