import type { Metadata } from 'next';
import Link from 'next/link';
import { getLeaderboardView, getOwnBadgesSummary, getOwnDashboard, getOwnHistory } from '../../../server/api.ts';
import type { HistoryPageDTO } from '../../../contracts/index.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode, type Loaded } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { ProgressBar } from '../../../components/ProgressBar.tsx';
import { HistoryTable } from '../../../components/HistoryTable.tsx';
import { SpaceJourney } from '../../../components/SpaceJourney.tsx';
import { BadgesSection } from '../../../components/BadgesSection.tsx';
import { toProgressView } from '../../../view-models/progress.ts';
import { toHistoryRows, readCursor } from '../../../view-models/history.ts';
import { formatDate, pickLocalized } from '../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('dashboard.title') };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, t } = await getT();
  const cursor = readCursor((await searchParams).cursor);

  const [dash, older] = await Promise.all([
    load(getOwnDashboard),
    cursor ? load(() => getOwnHistory(cursor)) : Promise.resolve(null),
  ]);
  if (!dash.ok) {
    redirectForSessionCode(dash.code);
    return <ErrorState code={dash.code} t={t} retryHref="/dashboard" />;
  }
  const d = dash.data;
  const [badgesSummary, ranking] = await Promise.all([
    load(() => getOwnBadgesSummary(d.progress.balance)), load(() => getLeaderboardView('all')),
  ]);
  const progress = toProgressView(d.progress, locale);
  const history: Loaded<HistoryPageDTO> = older ?? { ok: true, data: d.history };

  return (
    <div className="stack">
      <h1>{t('dashboard.greeting', { name: d.user.name })}</h1>

      <div className="grid">
        <section className="card" aria-labelledby="balance-label">
          <h2 id="balance-label" className="stat__label">{t('dashboard.balance')}</h2>
          <p className={`stat__value${progress.balanceIsNegative ? ' stat__value--negative' : ''}`} data-testid="balance">
            {t('common.points', { value: progress.balance })}
          </p>
          {progress.balanceIsNegative ? <p className="small">{t('dashboard.balanceNegative')}</p> : null}
        </section>
        <section className="card" aria-labelledby="level-label">
          <h2 id="level-label" className="stat__label">{t('dashboard.currentLevel')}</h2>
          <p className="stat__value" data-testid="current-level">
            {t('dashboard.levelLabel', { number: progress.currentLevelNumber, label: progress.currentLevelLabel })}
          </p>
        </section>
        {ranking.ok && (
          <section className="card" aria-labelledby="rank-label" data-testid="dashboard-rank">
            <h2 id="rank-label" className="stat__label">{t('leaderboard.yourPosition')}</h2>
            {ranking.data.viewer.rank !== null ? (
              <p className="stat__value">
                <span className={`rank-emblem rank-emblem--${ranking.data.viewer.rank <= 3 ? ['gold', 'silver', 'bronze'][ranking.data.viewer.rank - 1] : ranking.data.viewer.rank <= 10 ? 'top10' : 'star'}`} aria-hidden="true">★</span>{' '}
                {t('leaderboard.rank', { rank: ranking.data.viewer.rank })}
              </p>
            ) : <p className="small">{t('leaderboard.notRanked')}</p>}
            <p className="small"><Link href="/leaderboard">{t('nav.leaderboard')} →</Link></p>
          </section>
        )}
      </div>

      <section className="card stack" aria-labelledby="progress-heading">
        <h2 id="progress-heading">{t('dashboard.progressHeading')}</h2>
        {progress.next ? (
          <>
            <ProgressBar
              percent={progress.percent}
              labelledBy="progress-heading"
              valueText={t('dashboard.progressText', { balance: progress.balance, threshold: progress.next.threshold, number: progress.next.number })}
            />
            <p data-testid="progress-text">
              {t('dashboard.progressText', { balance: progress.balance, threshold: progress.next.threshold, number: progress.next.number })}
              {' '}
              <span className="muted">{t('dashboard.progressRemaining', { remaining: progress.next.remaining })}</span>
            </p>
          </>
        ) : (
          <>
            <ProgressBar percent={100} labelledBy="progress-heading" valueText={t('dashboard.maxLevel')} />
            <p>{t('dashboard.maxLevel')}</p>
          </>
        )}
      </section>

      <SpaceJourney balance={d.progress.balance} locale={locale} />

      {badgesSummary.ok ? (
        <BadgesSection summary={badgesSummary.data} locale={locale} />
      ) : null}

      <section className="card" aria-labelledby="credentials-heading">
        <h2 id="credentials-heading">{t('dashboard.credentialsHeading')}</h2>
        {d.credentials.length === 0 ? (
          <p className="muted">{t('dashboard.noCredentials')}</p>
        ) : (
          <>
            <ul className="plain-list" data-testid="credentials">
              {d.credentials.map((c) => {
                const label = pickLocalized(c, 'issuedLevelLabel', locale);
                const title = t('credential.title', { number: c.issuedLevelNumber, label });
                return (
                  <li key={c.id}>
                    <Link href={`/credentials/${encodeURIComponent(c.id)}`} aria-label={t('dashboard.credentialView', { title })}>
                      {title}
                    </Link>
                    {c.revoked ? <> <span className="tag tag--danger">{t('dashboard.revoked')}</span></> : null}
                    <br />
                    <span className="small">{t('dashboard.credentialIssuedLevel', { label: t('dashboard.levelLabel', { number: c.issuedLevelNumber, label }) })}</span>
                    {' · '}
                    <span className="small muted">{t('dashboard.credentialIssuedOn', { date: formatDate(c.issuedAt, locale) })}</span>
                  </li>
                );
              })}
            </ul>
            <p className="muted small">{t('dashboard.snapshotNote')}</p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="history" id="history-section">
        <h2 id="history" tabIndex={-1}>{t('history.heading')}</h2>
        {cursor ? <p className="muted small">{t('history.olderPage')}</p> : null}
        {history.ok ? (
          <>
            <HistoryTable rows={toHistoryRows(history.data.items, locale)} t={t} />
            <p className="button-row">
              {cursor ? <Link href="/dashboard#history">{t('history.newest')}</Link> : null}
              {history.data.nextCursor ? (
                <Link href={`/dashboard?cursor=${encodeURIComponent(history.data.nextCursor)}#history`} data-testid="history-older">
                  {t('history.older')}
                </Link>
              ) : null}
            </p>
          </>
        ) : (
          <>
            <ErrorState code={history.code} t={t} headingLevel={2} />
            <p><Link href="/dashboard#history">{t('history.newest')}</Link></p>
          </>
        )}
      </section>
    </div>
  );
}
