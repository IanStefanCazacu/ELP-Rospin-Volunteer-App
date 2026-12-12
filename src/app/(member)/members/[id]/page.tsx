import type { Metadata } from 'next';
import Link from 'next/link';
import { getMemberProfileView } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { StarAvatar } from '../../../../components/leaderboard/Leaderboard.tsx';
import { BadgeIcon } from '../../../../components/BadgeIcon.tsx';
import type { BadgeIconKey } from '../../../../server/achievements/catalog.ts';
import { formatDateTime } from '../../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('profile.title') };
}

/** Member profile as other signed-in members see it (public, active profiles only; always one's own). */
export default async function MemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, locale } = await getT();
  const result = await load(() => getMemberProfileView(id));
  if (!result.ok) {
    redirectForSessionCode(result.code);
    return <ErrorState code={result.code} t={t} />;
  }
  const p = result.data;
  const levelLabel = locale === 'ro' ? p.levelLabelRo : p.levelLabelEn;
  const emblem = p.rank === 1 ? 'gold' : p.rank === 2 ? 'silver' : p.rank === 3 ? 'bronze' : p.rank !== null && p.rank <= 10 ? 'top10' : 'star';
  return (
    <div className="stack" data-testid="member-profile">
      <Link href="/leaderboard">← {t('profile.back')}</Link>
      <section className="card member-profile">
        <StarAvatar name={p.name} userId={p.userId} size="lg" />
        <div className="stack">
          <h1>{p.name}</h1>
          {p.isViewer && <span className="tag">{t('profile.you')}</span>}
          <dl className="details">
            <dt>{t('profile.rank')}</dt>
            <dd data-testid="profile-rank">
              {p.rank !== null
                ? <><span className={`rank-emblem rank-emblem--${emblem}`} aria-hidden="true">★</span> {t('profile.rankValue', { rank: p.rank, total: p.totalRanked })}</>
                : t('profile.notRanked')}
            </dd>
            <dt>{t('profile.points')}</dt><dd>{t('common.points', { value: p.lifetimePoints })}</dd>
            <dt>{t('profile.level')}</dt><dd>{p.levelNumber}{levelLabel ? ` · ${levelLabel}` : ''}</dd>
          </dl>
        </div>
      </section>
      <section className="card stack" aria-labelledby="profile-badges">
        <h2 id="profile-badges">{t('profile.badges')}</h2>
        <p className="muted small">{t('profile.badgesNote')}</p>
        {p.badges.length === 0 ? <p>{t('profile.noBadges')}</p> : (
          <ul className="profile-badges">
            {p.badges.map((b) => (
              <li key={b.code} className={`profile-badge profile-badge--${b.rarity}`}>
                <BadgeIcon icon={b.icon as BadgeIconKey} />
                <span>{locale === 'ro' ? b.nameRo : b.nameEn}</span>
                <span className="muted small">{formatDateTime(b.awardedAt, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
