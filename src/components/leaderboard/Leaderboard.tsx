'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { LeaderboardDTO, LeaderboardEntryDTO, LeaderboardPeriod } from '../../contracts/index.ts';

const PERIODS: LeaderboardPeriod[] = ['all', 'month', 'week'];
const REFRESH_MS = 30_000;

/** Initials avatar with a stable hue per user (no profile pictures are stored). */
export function StarAvatar({ name, userId, size = 'md' }: { name: string; userId: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '★';
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span className={`star-avatar star-avatar--${size}`} style={{ ['--avatar-hue' as string]: String(h) }} aria-hidden="true">{initials}</span>;
}

/** Counts from the previous value to the new one (instant when reduced motion is preferred). */
function AnimatedPoints({ value, label }: { value: number; label: (v: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return; }
    let frame = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{label(shown)}</>;
}

type Celebration = 'first' | 'top10' | 'climb' | null;

export function Leaderboard({ data }: { data: LeaderboardDTO }) {
  const t = useTranslations('leaderboard');
  const locale = useLocale();
  const router = useRouter();
  const [celebration, setCelebration] = useState<{ kind: Celebration; rank: number } | null>(null);
  const fmt = (v: number) => t('points', { value: v.toLocaleString(locale === 'ro' ? 'ro-RO' : 'en-GB') });

  // Live updates: refresh server data periodically and when the tab regains focus.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh(); };
    const id = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(id); window.removeEventListener('focus', refresh); };
  }, [router]);

  // Climb detection against the last rank this browser saw for the period.
  const rank = data.viewer.rank;
  useEffect(() => {
    if (rank === null) return;
    const key = `rospin.leaderboard.rank.${data.period}`;
    const previous = Number(window.localStorage.getItem(key) ?? '0') || null;
    window.localStorage.setItem(key, String(rank));
    if (previous === null || rank >= previous) return;
    const kind: Celebration = rank === 1 ? 'first' : rank <= 10 && previous > 10 ? 'top10' : 'climb';
    setCelebration({ kind, rank });
    const id = window.setTimeout(() => setCelebration(null), 6000);
    return () => window.clearTimeout(id);
  }, [rank, data.period]);

  const podium = data.entries.slice(0, 3);
  const rest = data.entries.slice(3);
  const viewerOutside = data.viewer.ranked && rank !== null && !data.entries.some((e) => e.isViewer);
  const podiumOrder = [podium[1], podium[0], podium[2]].filter(Boolean) as LeaderboardEntryDTO[];

  return (
    <div className="leaderboard stack" data-testid="leaderboard">
      <div className="leaderboard__sky" aria-hidden="true" />
      <nav className="leaderboard__tabs" aria-label={t('periods')}>
        {PERIODS.map((p) => (
          <Link key={p} href={p === 'all' ? '/leaderboard' : `/leaderboard?period=${p}`} scroll={false}
            className={`leaderboard__tab${p === data.period ? ' is-active' : ''}`} aria-current={p === data.period ? 'page' : undefined}
            data-testid={`period-${p}`}>
            {t(p)}
          </Link>
        ))}
      </nav>

      {celebration && (
        <p className={`leaderboard__celebration leaderboard__celebration--${celebration.kind}`} role="status" aria-live="polite" data-testid="leaderboard-celebration">
          {celebration.kind === 'first' ? t('reachedFirst') : celebration.kind === 'top10' ? t('enteredTop10') : t('climbed', { rank: celebration.rank })}
        </p>
      )}

      <ViewerPanel data={data} fmt={fmt} />

      <div key={data.period} className="leaderboard__body stack">
        {data.entries.length === 0 ? <p className="card">{t('empty')}</p> : (
          <>
            <section aria-labelledby="podium-heading">
              <h2 id="podium-heading" className="visually-hidden">{t('podium')}</h2>
              <ol className="podium" data-testid="podium" style={{ ['--podium-count' as string]: String(podiumOrder.length) }}>
                {podiumOrder.map((e) => (
                  <li key={e.userId} className={`podium__place podium__place--${e.rank}${e.isViewer ? ' is-viewer' : ''}`} data-rank={e.rank}>
                    <Link href={`/members/${encodeURIComponent(e.userId)}`} className="podium__star" aria-label={t('viewProfile', { name: e.name })}>
                      {e.rank === 1 && <span className="podium__crown" aria-hidden="true">★</span>}
                      <span className="podium__orbit" aria-hidden="true" />
                      <StarAvatar name={e.name} userId={e.userId} size={e.rank === 1 ? 'lg' : 'md'} />
                    </Link>
                    <p className="podium__name"><Link href={`/members/${encodeURIComponent(e.userId)}`}>{e.name}</Link>{e.isViewer && <span className="tag">{t('you')}</span>}</p>
                    <p className="podium__points"><AnimatedPoints value={e.points} label={fmt} /></p>
                    <div className="podium__platform" aria-hidden="true"><span>{e.rank}</span></div>
                    <span className="visually-hidden">{t('rank', { rank: e.rank })}</span>
                  </li>
                ))}
              </ol>
            </section>
            {rest.length > 0 && (
              <section aria-labelledby="ranking-heading" className="stack">
                <h2 id="ranking-heading">{t('others')}</h2>
                <ol className="ranking" start={4} data-testid="ranking-list">
                  {rest.map((e) => <RankingRow key={e.userId} entry={e} fmt={fmt} />)}
                </ol>
              </section>
            )}
          </>
        )}
        {viewerOutside && rank !== null && (
          <ol className="ranking ranking--viewer" start={rank} aria-label={t('yourPosition')}>
            <RankingRow entry={{
              rank, userId: 'viewer', name: t('you'), points: data.viewer.periodPoints, lifetimePoints: data.viewer.lifetimePoints,
              levelNumber: 0, levelLabelRo: '', levelLabelEn: '', isViewer: true,
            }} fmt={fmt} noLink />
          </ol>
        )}
        <p className="muted small">{t('tieRule')} · {t('updated', { time: new Date(data.generatedAt).toLocaleTimeString(locale === 'ro' ? 'ro-RO' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' }) })}</p>
      </div>
    </div>
  );
}

function RankingRow({ entry: e, fmt, noLink = false }: { entry: LeaderboardEntryDTO; fmt: (v: number) => string; noLink?: boolean }) {
  const t = useTranslations('leaderboard');
  const locale = useLocale();
  const label = locale === 'ro' ? e.levelLabelRo : e.levelLabelEn;
  return (
    <li className={`ranking__row${e.isViewer ? ' is-viewer' : ''}${e.rank <= 10 ? ' is-top10' : ''}`} data-testid={e.isViewer ? 'ranking-viewer' : undefined}>
      <span className="ranking__pos" aria-hidden="true">{e.rank}</span>
      <StarAvatar name={e.name} userId={e.userId} size="sm" />
      <span className="ranking__who">
        {noLink ? <span className="ranking__name">{e.name}</span>
          : <Link className="ranking__name" href={`/members/${encodeURIComponent(e.userId)}`}>{e.name}</Link>}
        {e.levelNumber > 0 && <span className="muted small">{t('level', { number: e.levelNumber })}{label ? ` · ${label}` : ''}</span>}
      </span>
      {e.isViewer && !noLink && <span className="tag">{t('you')}</span>}
      <span className="ranking__points"><AnimatedPoints value={e.points} label={fmt} /></span>
    </li>
  );
}

function ViewerPanel({ data, fmt }: { data: LeaderboardDTO; fmt: (v: number) => string }) {
  const t = useTranslations('leaderboard');
  const v = data.viewer;
  return (
    <section className={`card leaderboard__viewer${v.rank === 1 ? ' is-first' : ''}`} aria-labelledby="viewer-heading" data-testid="leaderboard-viewer">
      <h2 id="viewer-heading" className="stat__label">{t('yourPosition')}</h2>
      {v.ranked && v.rank !== null ? <p className="leaderboard__viewer-rank">{t('yourRank', { rank: v.rank, total: data.totalRanked })}</p>
        : !v.eligible ? <p>{t('notRanked')} <Link href="/settings/privacy">{t('privacyLink')}</Link></p>
        : <p>{t('notRankedPeriod')}</p>}
      <dl className="details">
        <dt>{t('lifetime')}</dt><dd><AnimatedPoints value={v.lifetimePoints} label={fmt} /></dd>
        {data.period !== 'all' && <><dt>{t('periodPoints')}</dt><dd><AnimatedPoints value={v.periodPoints} label={fmt} /></dd></>}
      </dl>
      {v.rank === 1 ? <p className="leaderboard__first">{t('first')}</p>
        : v.gapToNext !== null ? <p>{t('gapToNext', { points: v.gapToNext })}</p> : null}
      {v.ranked && v.gapToTop10 === 0 && v.rank !== 1 && <p>{t('inTop10')}</p>}
      {v.ranked && v.gapToTop10 !== null && v.gapToTop10 > 0 && <p>{t('gapToTop10', { points: v.gapToTop10 })}</p>}
    </section>
  );
}
