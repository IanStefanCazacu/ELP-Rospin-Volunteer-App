import type { Metadata } from 'next';
import { getLeaderboardView } from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { Leaderboard } from '../../../components/leaderboard/Leaderboard.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('leaderboard.title') };
}

/** Global leaderboard (signed-in members). Rankings are computed on the server from the points ledger. */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t } = await getT();
  const raw = (await searchParams).period;
  const period = raw === 'month' || raw === 'week' ? raw : 'all';
  const result = await load(() => getLeaderboardView(period));
  if (!result.ok) {
    redirectForSessionCode(result.code);
    return <ErrorState code={result.code} t={t} retryHref="/leaderboard" />;
  }
  return (
    <div className="stack">
      <h1>{t('leaderboard.title')}</h1>
      <p className="muted">{t('leaderboard.intro')}</p>
      <Leaderboard data={result.data} />
    </div>
  );
}
