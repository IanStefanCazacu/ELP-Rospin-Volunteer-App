'use client';

import { useState } from 'react';

export interface CelestialDestination {
  id: string;
  number: number;
  code:
    | 'earth'
    | 'moon'
    | 'mars'
    | 'jupiter'
    | 'saturn'
    | 'uranus'
    | 'neptune'
    | 'pluto'
    | 'beyond';
  nameRo: string;
  nameEn: string;
  distance: string;
  threshold: number;
  descriptionRo: string;
  descriptionEn: string;
  isFuture?: boolean;
  /** Offset from center axis: negative = left, positive = right (matches winding sketch) */
  offsetX: number;
}

export const SPACE_DESTINATIONS: CelestialDestination[] = [
  {
    id: 'lvl-1',
    number: 1,
    code: 'earth',
    nameRo: 'Pământul',
    nameEn: 'Earth',
    distance: '0 km',
    threshold: 0,
    descriptionRo: 'Punctul de plecare al călătoriei tale în ROSPIN. Fiecare misiune mare începe acasă.',
    descriptionEn: 'The starting point of your ROSPIN journey. Every great mission begins at home.',
    offsetX: -18,
  },
  {
    id: 'lvl-2',
    number: 2,
    code: 'moon',
    nameRo: 'Luna',
    nameEn: 'The Moon',
    distance: '384,400 km',
    threshold: 150,
    descriptionRo: 'Primul pas dincolo de atmosfera terestră. Cratere antice și orbite selenare.',
    descriptionEn: 'Your first step beyond Earth’s atmosphere. Ancient craters and lunar orbits.',
    offsetX: 20,
  },
  {
    id: 'lvl-3',
    number: 3,
    code: 'mars',
    nameRo: 'Marte',
    nameEn: 'Mars',
    distance: '225M km',
    threshold: 400,
    descriptionRo: 'Planeta Roșie — următoarea frontieră pentru explorarea umană și robotică.',
    descriptionEn: 'The Red Planet — the next frontier for robotic and human exploration.',
    offsetX: -20,
  },
  {
    id: 'lvl-4',
    number: 4,
    code: 'jupiter',
    nameRo: 'Jupiter',
    nameEn: 'Jupiter',
    distance: '778M km',
    threshold: 750,
    descriptionRo: 'Cel mai mare gigant gazos al sistemului solar, cunoscut pentru Marea Pată Roșie.',
    descriptionEn: 'The largest gas giant in the solar system, crowned by the Great Red Spot.',
    offsetX: 18,
  },
  {
    id: 'lvl-5',
    number: 5,
    code: 'saturn',
    nameRo: 'Saturn',
    nameEn: 'Saturn',
    distance: '1.4B km',
    threshold: 1200,
    descriptionRo: 'Faimos pentru inelele sale iconice de gheață și praf cosmic.',
    descriptionEn: 'Famous for its iconic rings of ice and cosmic dust.',
    offsetX: -18,
  },
  {
    id: 'lvl-6',
    number: 6,
    code: 'uranus',
    nameRo: 'Uranus',
    nameEn: 'Uranus',
    distance: '2.9B km',
    threshold: 1800,
    descriptionRo: 'Un gigant de gheață înclinat, adânc în sistemul solar exterior.',
    descriptionEn: 'A tilted ice giant deep in the outer solar system.',
    offsetX: 20,
  },
  {
    id: 'lvl-7',
    number: 7,
    code: 'neptune',
    nameRo: 'Neptun',
    nameEn: 'Neptune',
    distance: '4.5B km',
    threshold: 2600,
    descriptionRo: 'O lume albastră misterioasă, bătută de cele mai puternice vânturi din sistem.',
    descriptionEn: 'A mysterious blue world swept by the fastest winds in the solar system.',
    offsetX: -16,
  },
  {
    id: 'lvl-8',
    number: 8,
    code: 'pluto',
    nameRo: 'Pluto',
    nameEn: 'Pluto',
    distance: '5.9B km',
    threshold: 3600,
    descriptionRo: 'Destinația îndepărtată de la marginea Centurii Kuiper.',
    descriptionEn: 'A remote destination at the edge of the Kuiper Belt.',
    offsetX: 16,
  },
  {
    id: 'lvl-future',
    number: 9,
    code: 'beyond',
    nameRo: 'Spațiul Profund',
    nameEn: 'Deep Space',
    distance: '∞ ly',
    threshold: 5000,
    descriptionRo: 'Exoplanete, nebuloase, stele și găuri negre — niveluri viitoare.',
    descriptionEn: 'Exoplanets, nebulae, stars, and black holes — future destinations.',
    isFuture: true,
    offsetX: 0,
  },
];

function CelestialIcon({ code, locked }: { code: CelestialDestination['code']; locked: boolean }) {
  const cls = `celestial-svg${locked ? ' celestial-svg--locked' : ''}`;

  switch (code) {
    case 'earth':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id="earth-ocean" cx="35%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#35c8ff" />
              <stop offset="55%" stopColor="#1491d4" />
              <stop offset="100%" stopColor="#0a396b" />
            </radialGradient>
            <clipPath id="earth-clip">
              <circle cx="40" cy="40" r="30" />
            </clipPath>
          </defs>
          <circle cx="40" cy="40" r="35" fill="#14b4e4" opacity="0.16" />
          <circle cx="40" cy="40" r="30" fill="url(#earth-ocean)" />
          <g clipPath="url(#earth-clip)">
            <path d="M22 24c6-3 14-1 16 4s-2 9-7 11-9 5-12 1-3-13 3-16z" fill="#3dbb6e" />
            <path d="M46 31c5-2 13 1 15 7s-1 14-8 16-9-4-11-9-1-12 4-14z" fill="#2ea85d" />
            <path d="M27 52c4-2 9 1 10 5s-4 9-9 8-6-9-1-13z" fill="#3dbb6e" />
            <ellipse cx="40" cy="12" rx="14" ry="4.5" fill="#eef9ff" opacity="0.88" />
            <ellipse cx="42" cy="69" rx="12" ry="3.8" fill="#eef9ff" opacity="0.82" />
            <path d="M16 36c8-2 14 2 22 0" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.4" fill="none" />
          </g>
          <circle cx="40" cy="40" r="30" fill="none" stroke="rgba(124,220,255,0.45)" strokeWidth="1.2" />
        </svg>
      );

    case 'moon':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id="moon-grad" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#eceef2" />
              <stop offset="55%" stopColor="#b9bfc9" />
              <stop offset="100%" stopColor="#5e6673" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="32" fill="#d8dde6" opacity="0.1" />
          <circle cx="40" cy="40" r="24" fill="url(#moon-grad)" />
          <circle cx="31" cy="31" r="4.5" fill="#8b939f" opacity="0.65" />
          <circle cx="48" cy="35" r="3.2" fill="#7f8794" opacity="0.6" />
          <circle cx="38" cy="47" r="5" fill="#828a96" opacity="0.58" />
          <circle cx="51" cy="49" r="2.3" fill="#757d8a" opacity="0.65" />
          <circle cx="29" cy="45" r="2" fill="#929aa6" opacity="0.55" />
        </svg>
      );

    case 'mars':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id="mars-grad" cx="34%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#f4844a" />
              <stop offset="55%" stopColor="#d94e2c" />
              <stop offset="100%" stopColor="#6e1e12" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="33" fill="#f46c34" opacity="0.14" />
          <circle cx="40" cy="40" r="26" fill="url(#mars-grad)" />
          <ellipse cx="32" cy="30" rx="5.5" ry="3.5" fill="#9d2718" opacity="0.6" transform="rotate(-18 32 30)" />
          <circle cx="49" cy="38" r="4.8" fill="#8f2114" opacity="0.58" />
          <ellipse cx="36" cy="50" rx="6.5" ry="3" fill="#a82d1b" opacity="0.5" transform="rotate(12 36 50)" />
          <circle cx="47" cy="26" r="2.4" fill="#9d2718" opacity="0.55" />
          <ellipse cx="40" cy="17" rx="9" ry="2.2" fill="#ffe7dc" opacity="0.62" />
        </svg>
      );

    case 'jupiter':
      return (
        <svg className={cls} viewBox="0 0 92 92" aria-hidden="true">
          <defs>
            <radialGradient id="jupiter-grad" cx="34%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#f6dfc0" />
              <stop offset="45%" stopColor="#d79b66" />
              <stop offset="100%" stopColor="#6d4327" />
            </radialGradient>
            <clipPath id="jupiter-clip">
              <circle cx="46" cy="46" r="35" />
            </clipPath>
          </defs>
          <circle cx="46" cy="46" r="41" fill="#f4b56a" opacity="0.12" />
          <circle cx="46" cy="46" r="35" fill="url(#jupiter-grad)" />
          <g clipPath="url(#jupiter-clip)">
            <rect x="8" y="22" width="76" height="6" rx="3" fill="#b87646" opacity="0.55" />
            <rect x="8" y="33" width="76" height="7" rx="3.5" fill="#f2d6b4" opacity="0.45" />
            <rect x="8" y="45" width="76" height="8" rx="4" fill="#a95c34" opacity="0.5" />
            <rect x="8" y="58" width="76" height="6" rx="3" fill="#e6bc8e" opacity="0.4" />
            <rect x="8" y="68" width="76" height="5" rx="2.5" fill="#8b5532" opacity="0.55" />
            <ellipse cx="56" cy="52" rx="8.5" ry="5" fill="#c94b2d" opacity="0.88" />
            <ellipse cx="56" cy="52" rx="5" ry="2.6" fill="#e8744c" opacity="0.7" />
          </g>
        </svg>
      );

    case 'saturn':
      return (
        <svg className={cls} viewBox="0 0 112 80" aria-hidden="true">
          <defs>
            <radialGradient id="saturn-grad" cx="38%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#ffeaad" />
              <stop offset="55%" stopColor="#d8b365" />
              <stop offset="100%" stopColor="#6f5324" />
            </radialGradient>
            <linearGradient id="saturn-ring" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ffd12d" stopOpacity="0.18" />
              <stop offset="30%" stopColor="#f3dfa2" stopOpacity="0.78" />
              <stop offset="50%" stopColor="#c9a55c" stopOpacity="0.55" />
              <stop offset="72%" stopColor="#f5e4b2" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#ffd12d" stopOpacity="0.16" />
            </linearGradient>
          </defs>
          <ellipse cx="56" cy="40" rx="50" ry="13" fill="none" stroke="url(#saturn-ring)" strokeWidth="7" transform="rotate(-16 56 40)" />
          <circle cx="56" cy="40" r="24" fill="url(#saturn-grad)" />
          <path d="M8 53c16 8 68 8 96-26" fill="none" stroke="url(#saturn-ring)" strokeWidth="6.5" strokeLinecap="round" opacity="0.9" />
          <ellipse cx="56" cy="40" rx="44" ry="10.5" fill="none" stroke="rgba(255,235,170,0.28)" strokeWidth="1.2" transform="rotate(-16 56 40)" />
        </svg>
      );

    case 'uranus':
      return (
        <svg className={cls} viewBox="0 0 92 80" aria-hidden="true">
          <defs>
            <radialGradient id="uranus-grad" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#c8f6ff" />
              <stop offset="55%" stopColor="#6ed0e0" />
              <stop offset="100%" stopColor="#287082" />
            </radialGradient>
          </defs>
          <circle cx="46" cy="40" r="32" fill="#14b4e4" opacity="0.12" />
          <ellipse cx="46" cy="40" rx="37" ry="8" fill="none" stroke="rgba(180,242,255,0.42)" strokeWidth="2.5" transform="rotate(62 46 40)" />
          <circle cx="46" cy="40" r="22" fill="url(#uranus-grad)" />
        </svg>
      );

    case 'neptune':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id="neptune-grad" cx="34%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#5aa0ff" />
              <stop offset="55%" stopColor="#1e4fd6" />
              <stop offset="100%" stopColor="#0a1c5e" />
            </radialGradient>
            <clipPath id="neptune-clip">
              <circle cx="40" cy="40" r="24" />
            </clipPath>
          </defs>
          <circle cx="40" cy="40" r="32" fill="#1464e4" opacity="0.18" />
          <circle cx="40" cy="40" r="24" fill="url(#neptune-grad)" />
          <g clipPath="url(#neptune-clip)">
            <path d="M14 31c12-4 28 2 52-3" stroke="#85c4ff" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" fill="none" />
            <path d="M14 44c14 3 32-3 52 2" stroke="#4f8fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" fill="none" />
            <ellipse cx="34" cy="48" rx="6" ry="3.2" fill="#0d2875" opacity="0.72" />
          </g>
        </svg>
      );

    case 'pluto':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id="pluto-grad" cx="36%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#e2d5c8" />
              <stop offset="55%" stopColor="#a69180" />
              <stop offset="100%" stopColor="#4c3e35" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="28" fill="#a69180" opacity="0.1" />
          <circle cx="40" cy="40" r="19" fill="url(#pluto-grad)" />
          <path d="M40 43c-3-4-8-4-8 0 0 3.5 8 7.5 8 7.5s8-4 8-7.5c0-4-5-4-8 0z" fill="#f3ebe1" opacity="0.68" />
        </svg>
      );

    case 'beyond':
      return (
        <svg className={cls} viewBox="0 0 88 88" aria-hidden="true">
          <defs>
            <radialGradient id="nebula-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0a0a0a" />
              <stop offset="32%" stopColor="#0a0a0a" />
              <stop offset="44%" stopColor="#ffd12d" stopOpacity="0.95" />
              <stop offset="62%" stopColor="#f46c34" stopOpacity="0.55" />
              <stop offset="82%" stopColor="#14b4e4" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="44" cy="44" r="38" fill="url(#nebula-glow)" />
          <ellipse cx="44" cy="44" rx="34" ry="10" fill="none" stroke="rgba(255,209,45,0.55)" strokeWidth="2" transform="rotate(-18 44 44)" />
          <circle cx="44" cy="44" r="14" fill="#050505" stroke="rgba(255,209,45,0.85)" strokeWidth="1.5" />
        </svg>
      );
  }
}

export function SpaceJourney({
  balance,
  locale,
}: {
  balance: number;
  locale: 'ro' | 'en';
}) {
  // Determine status for each destination based on current points balance
  const getStatus = (dest: CelestialDestination, index: number): 'completed' | 'current' | 'locked' | 'future' => {
    if (dest.isFuture) return 'future';
    const next = SPACE_DESTINATIONS[index + 1];
    if (balance >= dest.threshold) {
      if (next && !next.isFuture && balance >= next.threshold) {
        return 'completed';
      }
      return 'current';
    }
    return 'locked';
  };

  const defaultSelected =
    SPACE_DESTINATIONS.find((d, i) => getStatus(d, i) === 'current')?.id ?? SPACE_DESTINATIONS[0].id;
  const [selectedId, setSelectedId] = useState<string>(defaultSelected);

  const selectedIndex = SPACE_DESTINATIONS.findIndex((d) => d.id === selectedId);
  const selected = SPACE_DESTINATIONS[selectedIndex >= 0 ? selectedIndex : 0];
  const selectedStatus = getStatus(selected, selectedIndex >= 0 ? selectedIndex : 0);
  const remaining = Math.max(0, selected.threshold - balance);

  // Reverse for display so Level 1 (Earth) sits at the bottom and Deep Space ascends to the top
  const ascending = [...SPACE_DESTINATIONS].reverse();

  return (
    <section className="card space-journey" aria-labelledby="journey-heading">
      <div className="space-journey__header">
        <div>
          <p className="stat__label">
            {locale === 'ro' ? 'Harta progresului spațial' : 'Space progression map'}
          </p>
          <h2 id="journey-heading" className="space-journey__title">
            {locale === 'ro' ? 'Călătoria prin Univers' : 'Journey Through Space'}
          </h2>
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
        {/* Bottom-to-top serpentine celestial path matching the reference sketch */}
        <div className="journey-map" role="list" aria-label={locale === 'ro' ? 'Niveluri cosmice' : 'Cosmic levels'}>
          {ascending.map((dest) => {
            const origIndex = SPACE_DESTINATIONS.findIndex((d) => d.id === dest.id);
            const status = getStatus(dest, origIndex);
            const isSelected = dest.id === selected.id;
            const isLocked = status === 'locked' || status === 'future';
            const side = dest.offsetX < 0 ? 'left' : dest.offsetX > 0 ? 'right' : 'center';
            const showConnectorUp = origIndex < SPACE_DESTINATIONS.length - 1;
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
                  className={`journey-node journey-node--${status}${isSelected ? ' journey-node--selected' : ''}`}
                  onClick={() => setSelectedId(dest.id)}
                  aria-pressed={isSelected}
                  data-testid={`journey-level-${dest.code}`}
                >
                  <span className="journey-pill">
                    <span className="journey-pill__num">
                      {dest.isFuture ? '∞' : dest.number}
                    </span>
                    <span className="journey-pill__label">
                      {locale === 'ro' ? dest.nameRo : dest.nameEn}
                    </span>
                    {status === 'completed' ? (
                      <span className="journey-pill__status" aria-label={locale === 'ro' ? 'Finalizat' : 'Completed'}>✓</span>
                    ) : null}
                    {status === 'locked' ? (
                      <span className="journey-pill__status" aria-label={locale === 'ro' ? 'Blocat' : 'Locked'}>🔒</span>
                    ) : null}
                  </span>

                  <span className="journey-planet">
                    <CelestialIcon code={dest.code} locked={isLocked} />
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Selected Destination Detail Panel */}
        <aside className="journey-detail" aria-live="polite" data-testid="journey-detail">
          <div className="journey-detail__hero">
            <CelestialIcon code={selected.code} locked={selectedStatus === 'locked' || selectedStatus === 'future'} />
          </div>

          <div className="journey-detail__meta">
            <span className={`tag${
              selectedStatus === 'completed'
                ? ' tag--success'
                : selectedStatus === 'current'
                  ? ' tag--warning'
                  : ''
            }`}>
              {selectedStatus === 'completed'
                ? locale === 'ro' ? 'Finalizat' : 'Completed'
                : selectedStatus === 'current'
                  ? locale === 'ro' ? 'Destinația curentă' : 'Current destination'
                  : selectedStatus === 'future'
                    ? locale === 'ro' ? 'În curând' : 'Coming soon'
                    : locale === 'ro' ? 'Blocat' : 'Locked'}
            </span>
            <span className="mono muted small">{selected.distance}</span>
          </div>

          <h3 className="journey-detail__name">
            {selected.isFuture
              ? locale === 'ro' ? selected.nameRo : selected.nameEn
              : `${locale === 'ro' ? 'Nivelul' : 'Level'} ${selected.number} · ${locale === 'ro' ? selected.nameRo : selected.nameEn}`}
          </h3>

          <p className="muted">
            {locale === 'ro' ? selected.descriptionRo : selected.descriptionEn}
          </p>

          {!selected.isFuture ? (
            <div className="journey-detail__stats">
              <div>
                <span className="stat__label">{locale === 'ro' ? 'Prag necesar' : 'Threshold'}</span>
                <strong className="mono">{selected.threshold} pts</strong>
              </div>
              <div>
                <span className="stat__label">{locale === 'ro' ? 'Rămas' : 'Remaining'}</span>
                <strong className="mono">{remaining} pts</strong>
              </div>
            </div>
          ) : (
            <p className="small muted">
              {locale === 'ro'
                ? 'Mai multe obiecte cosmice vor fi deblocate pe măsură ce comunitatea ROSPIN crește.'
                : 'More cosmic objects will unlock as the ROSPIN platform expands.'}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
