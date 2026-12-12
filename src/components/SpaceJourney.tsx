'use client';

import { useEffect, useState } from 'react';
import { CelestialIcon } from './CelestialIcon.tsx';
import {
  ALL_DESTINATIONS,
  SPACE_CATEGORIES,
  type CelestialDestination,
} from './SpaceJourneyData.ts';

const LAST_LEVEL_STORAGE_KEY = 'rospin_last_unlocked_level';

type LevelStatus = 'completed' | 'current' | 'locked';

function getStatus(dest: CelestialDestination, balance: number): LevelStatus {
  const index = ALL_DESTINATIONS.findIndex((d) => d.id === dest.id);
  const next = ALL_DESTINATIONS[index + 1];
  if (balance >= dest.threshold) {
    if (next && balance >= next.threshold) return 'completed';
    return 'current';
  }
  return 'locked';
}

export function SpaceJourney({
  balance,
  locale,
}: {
  balance: number;
  locale: 'ro' | 'en';
}) {
  // Only show categories unlocked by the player's progression.
  // Category 1 (Solar System) is always unlocked; future categories stay hidden until reached.
  const unlockedCategories = SPACE_CATEGORIES.filter(
    (cat, idx) => idx === 0 || balance >= cat.unlockThreshold,
  );
  const activeCategory = unlockedCategories[unlockedCategories.length - 1];

  const defaultSelected =
    ALL_DESTINATIONS.find((d) => getStatus(d, balance) === 'current')?.id ??
    ALL_DESTINATIONS[0].id;
  const [selectedId, setSelectedId] = useState<string>(defaultSelected);
  const [justUnlockedId, setJustUnlockedId] = useState<string | null>(null);
  const [unlockedToast, setUnlockedToast] = useState<CelestialDestination | null>(null);

  const highestUnlocked =
    [...ALL_DESTINATIONS].reverse().find((d) => balance >= d.threshold) ??
    ALL_DESTINATIONS[0];

  useEffect(() => {
    try {
      const storedRaw = window.localStorage.getItem(LAST_LEVEL_STORAGE_KEY);
      if (storedRaw === null) {
        window.localStorage.setItem(LAST_LEVEL_STORAGE_KEY, String(highestUnlocked.number));
        return;
      }
      const prevNumber = Number(storedRaw);
      if (Number.isFinite(prevNumber) && highestUnlocked.number > prevNumber) {
        setJustUnlockedId(highestUnlocked.id);
        setUnlockedToast(highestUnlocked);
        window.localStorage.setItem(LAST_LEVEL_STORAGE_KEY, String(highestUnlocked.number));
      } else if (!Number.isFinite(prevNumber) || highestUnlocked.number < prevNumber) {
        window.localStorage.setItem(LAST_LEVEL_STORAGE_KEY, String(highestUnlocked.number));
      }
    } catch {
      // Ignore storage access errors
    }
  }, [highestUnlocked]);

  const selected =
    ALL_DESTINATIONS.find((d) => d.id === selectedId) ?? ALL_DESTINATIONS[0];
  const selectedCategory =
    SPACE_CATEGORIES.find((c) => c.id === selected.categoryId) ?? SPACE_CATEGORIES[0];
  const selectedStatus = getStatus(selected, balance);
  const remaining = Math.max(0, selected.threshold - balance);

  // Higher unlocked categories appear at the top so the player can scroll down through earlier ones.
  const displayCategories = [...unlockedCategories].reverse();

  return (
    <section
      className={`card space-journey space-journey--${activeCategory.id}`}
      aria-labelledby="journey-heading"
    >
      <div className="space-journey__header">
        <div>
          <p className="stat__label">
            {locale === 'ro'
              ? `Capitolul ${activeCategory.index} din 4 · ${activeCategory.nameRo}`
              : `Chapter ${activeCategory.index} of 4 · ${activeCategory.nameEn}`}
          </p>
          <h2 id="journey-heading" className="space-journey__title">
            {locale === 'ro' ? 'Călătoria prin Univers' : 'Journey Through Space'}
          </h2>
          <p className="journey-subtitle">
            {locale === 'ro' ? activeCategory.subtitleRo : activeCategory.subtitleEn}
          </p>
        </div>

        <div className="space-journey__legend" aria-label={locale === 'ro' ? 'Legendă' : 'Legend'}>
          <span className="legend-dot legend-dot--completed">
            {locale === 'ro' ? 'Finalizat' : 'Completed'}
          </span>
          <span className="legend-dot legend-dot--current">
            {locale === 'ro' ? 'Curent' : 'Current'}
          </span>
          <span className="legend-dot legend-dot--locked">
            {locale === 'ro' ? 'Blocat' : 'Locked'}
          </span>
        </div>
      </div>

      <div className="space-journey__layout">
        {/* Scrollable vertical column: shows ONLY unlocked categories, highest at top */}
        <div className="journey-chapters" data-testid="journey-chapters">
          {displayCategories.map((category, catDisplayIdx) => {
            const ascendingLevels = [...category.levels].reverse();
            const isCurrentChapter = category.id === activeCategory.id;
            const completedInCat = category.levels.filter(
              (l) => getStatus(l, balance) === 'completed',
            ).length;

            return (
              <div
                key={category.id}
                className={`journey-chapter journey-chapter--${category.id}${isCurrentChapter ? ' journey-chapter--active' : ''}${completedInCat === 8 ? ' journey-chapter--complete' : ''}`}
                data-testid={`journey-category-${category.id}`}
              >
                <div className="journey-chapter__header">
                  <div>
                    <span className="journey-chapter__kicker">
                      {locale === 'ro'
                        ? `Categoria ${category.index}`
                        : `Category ${category.index}`}
                    </span>
                    <h3 className="journey-chapter__name">
                      {locale === 'ro' ? category.nameRo : category.nameEn}
                    </h3>
                    <p className="journey-chapter__subtitle">
                      {locale === 'ro' ? category.subtitleRo : category.subtitleEn}
                    </p>
                  </div>
                  <span className="tag">
                    {completedInCat}/8
                  </span>
                </div>

                <div
                  className="journey-map"
                  role="list"
                  aria-label={locale === 'ro' ? category.nameRo : category.nameEn}
                >
                  {ascendingLevels.map((dest) => {
                    const status = getStatus(dest, balance);
                    const isSelected = dest.id === selected.id;
                    const isLocked = status === 'locked';
                    const side =
                      dest.offsetX < 0 ? 'left' : dest.offsetX > 0 ? 'right' : 'center';
                    const isTopOfCategory = dest.categoryLevel === 8;
                    const showConnectorUp = !isTopOfCategory;
                    const connectorActive = balance >= dest.threshold;

                    return (
                      <div
                        key={dest.id}
                        role="listitem"
                        className={`journey-row journey-row--${side}`}
                      >
                        {showConnectorUp ? (
                          <svg
                            className={`journey-connector journey-connector--${side}${connectorActive ? ' journey-connector--active' : ''}`}
                            viewBox="0 0 120 48"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            <path
                              d={
                                side === 'left'
                                  ? 'M32 46 C44 26, 76 22, 88 2'
                                  : side === 'right'
                                    ? 'M88 46 C76 26, 44 22, 32 2'
                                    : 'M60 46 L60 2'
                              }
                              fill="none"
                              strokeWidth="2.5"
                              strokeDasharray="6 7"
                              strokeLinecap="round"
                            />
                          </svg>
                        ) : null}

                        <button
                          type="button"
                          className={`journey-node journey-node--${status}${isSelected ? ' journey-node--selected' : ''}${dest.isMilestone ? ' journey-node--milestone' : ''}${justUnlockedId === dest.id ? ' journey-node--just-unlocked' : ''}`}
                          onClick={() => setSelectedId(dest.id)}
                          aria-pressed={isSelected}
                          data-testid={`journey-level-${dest.code}`}
                        >
                          <span className="journey-pill">
                            <span className="journey-pill__num">{dest.categoryLevel}</span>
                            <span className="journey-pill__label">
                              {isLocked && dest.categoryId !== 'solar'
                                ? locale === 'ro'
                                  ? 'Destinație blocată'
                                  : 'Locked destination'
                                : locale === 'ro'
                                  ? dest.nameRo
                                  : dest.nameEn}
                            </span>
                            {status === 'completed' ? (
                              <span
                                className="journey-pill__status"
                                aria-label={locale === 'ro' ? 'Finalizat' : 'Completed'}
                              >
                                ✓
                              </span>
                            ) : null}
                            {isLocked ? (
                              <span
                                className="journey-pill__status"
                                aria-label={locale === 'ro' ? 'Blocat' : 'Locked'}
                              >
                                🔒
                              </span>
                            ) : null}
                          </span>

                          <span className="journey-planet">
                            <CelestialIcon
                              code={dest.code}
                              locked={isLocked}
                              silhouette={isLocked && dest.categoryId !== 'solar'}
                            />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {catDisplayIdx < displayCategories.length - 1 ? (
                  <div className="journey-chapter__divider" aria-hidden="true">
                    <span>
                      {locale === 'ro'
                        ? '↓ Categorie anterioară deblocată'
                        : '↓ Previous unlocked category'}
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Sticky detail panel for the selected celestial destination */}
        <aside className="journey-detail" aria-live="polite" data-testid="journey-detail">
          <div className={`journey-detail__hero journey-detail__hero--${selected.categoryId}`}>
            <CelestialIcon
              code={selected.code}
              locked={selectedStatus === 'locked'}
              silhouette={selectedStatus === 'locked' && selected.categoryId !== 'solar'}
            />
          </div>

          <div className="journey-detail__meta">
            <span
              className={`tag${
                selectedStatus === 'completed'
                  ? ' tag--success'
                  : selectedStatus === 'current'
                    ? ' tag--warning'
                    : ''
              }`}
            >
              {selectedStatus === 'completed'
                ? locale === 'ro'
                  ? 'Finalizat'
                  : 'Completed'
                : selectedStatus === 'current'
                  ? locale === 'ro'
                    ? 'Destinația curentă'
                    : 'Current destination'
                  : locale === 'ro'
                    ? 'Blocat'
                    : 'Locked'}
            </span>
            <span className="mono muted small">{selected.distance}</span>
          </div>

          <p className="journey-chapter__kicker" style={{ margin: 0 }}>
            {locale === 'ro'
              ? `${selectedCategory.nameRo} · Nivel ${selected.categoryLevel}/8`
              : `${selectedCategory.nameEn} · Level ${selected.categoryLevel}/8`}
          </p>

          <h3 className="journey-detail__name">
            {selectedStatus === 'locked' && selected.categoryId !== 'solar'
              ? locale === 'ro'
                ? `Nivelul ${selected.categoryLevel} · Blocat`
                : `Level ${selected.categoryLevel} · Locked`
              : `${locale === 'ro' ? selected.nameRo : selected.nameEn}`}
          </h3>

          <p className="muted">
            {selectedStatus === 'locked' && selected.categoryId !== 'solar'
              ? locale === 'ro'
                ? 'Avansează în călătorie pentru a dezvălui această destinație cosmică.'
                : 'Progress further to reveal this cosmic destination.'
              : locale === 'ro'
                ? selected.descriptionRo
                : selected.descriptionEn}
          </p>

          <div className="journey-detail__stats">
            <div>
              <span className="stat__label">
                {locale === 'ro' ? 'Prag necesar' : 'Threshold'}
              </span>
              <strong className="mono">{selected.threshold} pts</strong>
            </div>
            <div>
              <span className="stat__label">
                {locale === 'ro' ? 'Rămas' : 'Remaining'}
              </span>
              <strong className="mono">{remaining} pts</strong>
            </div>
          </div>

          {selected.isMilestone ? (
            <p className="small journey-milestone-note">
              {locale === 'ro'
                ? '★ Nivel reper — finalizarea acestuia deblochează următoarea frontieră cosmică.'
                : '★ Milestone level — completing it unlocks the next cosmic frontier.'}
            </p>
          ) : null}
        </aside>
      </div>

      {unlockedToast ? (
        <div className="badge-toast-stack" style={{ left: '1.25rem', right: 'auto' }} aria-live="polite">
          <div className="badge-toast badge-toast--level">
            <div className="badge-toast__icon" style={{ background: 'transparent', width: '2.8rem', height: '2.8rem' }}>
              <CelestialIcon code={unlockedToast.code} locked={false} />
            </div>
            <div className="badge-toast__body">
              <span className="badge-toast__kicker" style={{ color: 'var(--c-blue)' }}>
                {locale === 'ro' ? 'Destinație nouă deblocată!' : 'New destination unlocked!'}
              </span>
              <strong className="badge-toast__name">
                {locale === 'ro' ? unlockedToast.nameRo : unlockedToast.nameEn}
              </strong>
              <span className="badge-toast__desc">
                {unlockedToast.distance} · {locale === 'ro' ? unlockedToast.descriptionRo : unlockedToast.descriptionEn}
              </span>
              <a
                href="#journey-heading"
                className="badge-toast__link"
                onClick={() => {
                  setSelectedId(unlockedToast.id);
                  setUnlockedToast(null);
                }}
              >
                {locale === 'ro' ? 'Explorează destinația →' : 'Explore destination →'}
              </a>
            </div>
            <button
              type="button"
              className="badge-toast__close"
              aria-label="Dismiss"
              onClick={() => setUnlockedToast(null)}
            >
              ✕
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
