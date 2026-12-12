'use client';

import { useEffect, useState } from 'react';
import { acknowledgeBadgeNotificationsAction } from '../server/actions/index.ts';
import type {
  BadgeCategory,
  BadgeRarity,
  ProfileBadgeItem,
  ProfileBadgesSummary,
} from '../server/achievements/catalog.ts';
import { BadgeIcon } from './BadgeIcon.tsx';

const CATEGORIES: Array<{ id: 'all' | BadgeCategory; labelRo: string; labelEn: string }> = [
  { id: 'all', labelRo: 'Toate', labelEn: 'All' },
  { id: 'activity', labelRo: 'Activitate & Consecvență', labelEn: 'Activity & Consistency' },
  { id: 'progression', labelRo: 'Progresie Niveluri', labelEn: 'Level Progression' },
  { id: 'special', labelRo: 'Realizări Speciale', labelEn: 'Special' },
  { id: 'exclusive', labelRo: 'Exclusive & Admin', labelEn: 'Exclusive & Admin' },
];

function rarityLabel(rarity: BadgeRarity, locale: 'ro' | 'en') {
  const labels: Record<BadgeRarity, { ro: string; en: string }> = {
    common: { ro: 'Comun', en: 'Common' },
    rare: { ro: 'Rar', en: 'Rare' },
    epic: { ro: 'Epic', en: 'Epic' },
    legendary: { ro: 'Legendar', en: 'Legendary' },
  };
  return labels[rarity][locale];
}

function categoryLabel(cat: BadgeCategory, locale: 'ro' | 'en') {
  const found = CATEGORIES.find((c) => c.id === cat);
  return found ? (locale === 'ro' ? found.labelRo : found.labelEn) : cat;
}

function formatShortDate(iso: string, locale: 'ro' | 'en') {
  return new Intl.DateTimeFormat(locale === 'ro' ? 'ro-RO' : 'en-GB', {
    dateStyle: 'medium',
  }).format(new Date(iso));
}

export function BadgesSection({
  summary,
  locale,
}: {
  summary: ProfileBadgesSummary;
  locale: 'ro' | 'en';
}) {
  const [activeCat, setActiveCat] = useState<'all' | BadgeCategory>('all');
  const [selected, setSelected] = useState<ProfileBadgeItem | null>(null);
  const [toastItems, setToastItems] = useState<ProfileBadgeItem[]>(summary.newlyEarned);
  const [closingIds, setClosingIds] = useState<string[]>([]);
  const newlyEarnedIds = new Set(summary.newlyEarned.map((i) => i.badge.id));

  function dismissToast(badgeId: string) {
    setClosingIds((prev) => [...prev, badgeId]);
    window.setTimeout(() => {
      setToastItems((prev) => prev.filter((x) => x.badge.id !== badgeId));
      setClosingIds((prev) => prev.filter((id) => id !== badgeId));
    }, 180);
  }

  useEffect(() => {
    if (summary.newlyEarned.length === 0) return;
    const ids = summary.newlyEarned.map((i) => i.badge.id);
    // Acknowledge server-side so notifications do not repeatedly appear
    void acknowledgeBadgeNotificationsAction({ badgeIds: ids });
  }, [summary.newlyEarned]);

  const filtered =
    activeCat === 'all'
      ? summary.items
      : summary.items.filter((i) => i.badge.category === activeCat);

  return (
    <>
      <section className="card stack" aria-labelledby="badges-heading" id="badges-section">
        <div className="badges-header">
          <div>
            <p className="stat__label">
              {locale === 'ro' ? 'Realizări & Distincții' : 'Achievements & Recognition'}
            </p>
            <h2 id="badges-heading" style={{ margin: 0 }}>
              {locale === 'ro' ? 'Insigne & Realizări' : 'Badges & Achievements'}
            </h2>
          </div>

          <div className="badges-header__meta">
            <span
              className={`tag tag--warning${summary.newlyEarned.length > 0 ? ' badge-counter--pulse' : ''}`}
              data-testid="badges-counter"
            >
              {summary.earnedCount} / {summary.totalVisibleCount}{' '}
              {locale === 'ro' ? 'insigne obținute' : 'badges earned'}
            </span>
            <span className="tag">
              {locale === 'ro'
                ? `Serie: ${summary.streakDays} zile`
                : `Streak: ${summary.streakDays}d`}
            </span>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="badges-tabs" role="tablist" aria-label={locale === 'ro' ? 'Categorii insigne' : 'Badge categories'}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCat === cat.id}
              className={`badges-tab${activeCat === cat.id ? ' badges-tab--active' : ''}`}
              onClick={() => setActiveCat(cat.id)}
            >
              {locale === 'ro' ? cat.labelRo : cat.labelEn}
            </button>
          ))}
        </div>

        {/* Badges Grid */}
        <div className="badges-grid" data-testid="badges">
          {filtered.map((item) => {
            const { badge, earned, record } = item;
            const name = locale === 'ro' ? badge.nameRo : badge.nameEn;
            const desc = locale === 'ro' ? badge.descriptionRo : badge.descriptionEn;
            return (
              <button
                key={badge.id}
                type="button"
                className={`badge-card badge-card--${badge.rarity}${earned ? ' badge-card--earned' : ' badge-card--locked'}${newlyEarnedIds.has(badge.id) ? ' badge-card--just-earned' : ''}`}
                onClick={() => setSelected(item)}
                data-testid={`badge-card-${badge.code}`}
              >
                <span className="badge-card__rarity">{rarityLabel(badge.rarity, locale)}</span>

                <span className="badge-card__icon-wrap">
                  <BadgeIcon icon={badge.icon} />
                </span>

                <span className="badge-card__name">{name}</span>
                <span className="badge-card__desc">{desc}</span>

                {earned && record?.reason ? (
                  <span className="badge-card__custom-note" data-testid={`badge-note-${badge.code}`}>
                    “{record.reason}”
                  </span>
                ) : null}

                <span className="badge-card__footer">
                  {earned && record
                    ? formatShortDate(record.awardedAt, locale)
                    : locale === 'ro'
                      ? 'Blocat'
                      : 'Locked'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Badge Detail Modal */}
      {selected ? (
        <div
          className="badge-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="badge-modal-title"
          onClick={() => setSelected(null)}
        >
          <div
            className={`badge-modal badge-card--${selected.badge.rarity}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="badge-modal__top">
              <span className="badge-card__rarity">
                {rarityLabel(selected.badge.rarity, locale)}
              </span>
              <button
                type="button"
                className="small"
                onClick={() => setSelected(null)}
                aria-label={locale === 'ro' ? 'Închide' : 'Close'}
              >
                ✕
              </button>
            </div>

            <div className="badge-modal__icon">
              <BadgeIcon icon={selected.badge.icon} />
            </div>

            <h3 id="badge-modal-title" className="badge-modal__title">
              {locale === 'ro' ? selected.badge.nameRo : selected.badge.nameEn}
            </h3>

            <p className="muted" style={{ margin: 0 }}>
              {locale === 'ro' ? selected.badge.descriptionRo : selected.badge.descriptionEn}
            </p>

            {selected.earned && selected.record?.reason ? (
              <div className="alert alert--info" style={{ width: '100%', textAlign: 'left' }}>
                <p className="small" style={{ margin: 0 }}>
                  <strong>{locale === 'ro' ? 'Mesaj:' : 'Note:'}</strong> {selected.record.reason}
                </p>
              </div>
            ) : null}

            <dl className="details badge-modal__details">
              <dt>{locale === 'ro' ? 'Categorie' : 'Category'}</dt>
              <dd>{categoryLabel(selected.badge.category, locale)}</dd>

              <dt>{locale === 'ro' ? 'Raritate' : 'Rarity'}</dt>
              <dd>{rarityLabel(selected.badge.rarity, locale)}</dd>

              <dt>{locale === 'ro' ? 'Status' : 'Status'}</dt>
              <dd>
                {selected.earned && selected.record
                  ? `${locale === 'ro' ? 'Obținut pe' : 'Earned on'} ${formatShortDate(selected.record.awardedAt, locale)}`
                  : locale === 'ro'
                    ? 'Neobținut încă'
                    : 'Not yet earned'}
              </dd>

              {selected.earned && selected.record?.awardSource === 'manual' && selected.record.awardedByAdminName ? (
                <>
                  <dt>{locale === 'ro' ? 'Acordat de' : 'Awarded by'}</dt>
                  <dd>{selected.record.awardedByAdminName}</dd>
                </>
              ) : null}
            </dl>
          </div>
        </div>
      ) : null}

      {/* Achievement Notification Toasts */}
      {toastItems.length > 0 ? (
        <div className="badge-toast-stack" aria-live="polite" data-testid="badge-notifications">
          {toastItems.slice(0, 3).map((item) => (
            <div
              key={item.badge.id}
              className={`badge-toast badge-toast--${item.badge.rarity}${closingIds.includes(item.badge.id) ? ' badge-toast--closing' : ''}`}
            >
              <div className="badge-toast__icon">
                <BadgeIcon icon={item.badge.icon} />
              </div>
              <div className="badge-toast__body">
                <span className="badge-toast__kicker">
                  {locale === 'ro' ? 'Insignă deblocată!' : 'Badge unlocked!'} · {rarityLabel(item.badge.rarity, locale)}
                </span>
                <strong className="badge-toast__name">
                  {locale === 'ro' ? item.badge.nameRo : item.badge.nameEn}
                </strong>
                <span className="badge-toast__desc">
                  {item.record?.reason ||
                    (locale === 'ro' ? item.badge.descriptionRo : item.badge.descriptionEn)}
                </span>
                <a
                  href="#badges-section"
                  className="badge-toast__link"
                  onClick={() => {
                    setSelected(item);
                    dismissToast(item.badge.id);
                  }}
                >
                  {locale === 'ro' ? 'Vezi în profil →' : 'View in profile →'}
                </a>
              </div>
              <button
                type="button"
                className="badge-toast__close"
                aria-label="Dismiss"
                onClick={() => dismissToast(item.badge.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
