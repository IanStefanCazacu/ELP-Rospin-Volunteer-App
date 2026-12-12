import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getAccountStatus, listLevels, listPointRules, listRecentAwards, listSimulationTargets,
} from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { SimulatorForm } from '../../../components/admin/SimulatorForm.tsx';
import { RuleEditor } from '../../../components/admin/RuleEditor.tsx';
import { LevelsEditor } from '../../../components/admin/LevelsEditor.tsx';
import { ReversalForm } from '../../../components/admin/ReversalForm.tsx';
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

  const [targets, rules, levels, awards] = await Promise.all([
    load(listSimulationTargets), load(listPointRules), load(listLevels), load(listRecentAwards),
  ]);

  return (
    <div className="stack">
      <h1>{t('admin.title')}</h1>
      <p className="muted">{t('admin.intro')}</p>
      <Link className="button" href="/admin/events">{t('events.adminHeading')}</Link>

      <section className="card stack" aria-labelledby="sim-heading">
        <h2 id="sim-heading">{t('admin.simHeading')}</h2>
        <p className="muted">{t('admin.simIntro')}</p>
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
      </section>

      <section className="card stack" aria-labelledby="reversal-heading">
        <h2 id="reversal-heading">{t('admin.reversalHeading')}</h2>
        <p className="muted">{t('admin.reversalIntro')}</p>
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
      </section>

      <section className="card stack" aria-labelledby="rules-heading">
        <h2 id="rules-heading">{t('admin.rulesHeading')}</h2>
        <p className="muted">{t('admin.rulesNote')}</p>
        {!rules.ok ? <ErrorState code={rules.code} t={t} headingLevel={2} />
          : rules.data.length === 0 ? <p>{t('admin.noRules')}</p>
          : rules.data.filter((r) => !r.pricingMode || r.pricingMode === 'FIXED').map((r) => <RuleEditor key={`${r.code}:${r.version}`} rule={r} />)}
      </section>

      <section className="card stack" aria-labelledby="levels-heading">
        <h2 id="levels-heading">{t('admin.levelsHeading')}</h2>
        <p className="muted">{t('admin.levelsIntro')}</p>
        {!levels.ok ? <ErrorState code={levels.code} t={t} headingLevel={2} />
          : <LevelsEditor key={levels.data.map((l) => `${l.number}:${l.threshold}`).join('|')} initial={toLevelDrafts(levels.data)} />}
      </section>
    </div>
  );
}
