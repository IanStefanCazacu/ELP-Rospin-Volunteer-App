'use client';

import type { CelestialCode } from './SpaceJourneyData.ts';

export function CelestialIcon({
  code,
  locked,
  silhouette = false,
}: {
  code: CelestialCode;
  locked: boolean;
  silhouette?: boolean;
}) {
  const cls = `celestial-svg${locked ? ' celestial-svg--locked' : ''}${silhouette ? ' celestial-svg--silhouette' : ''}`;

  switch (code) {
    /* ============ Category 1: Solar System (preserved unchanged) ============ */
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

    /* ============ Category 2: Deep Space ============ */
    case 'proxima_centauri':
    case 'barnards_star':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id={`redstar-${code}`} cx="45%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#ffe1a8" />
              <stop offset="38%" stopColor="#f46c34" />
              <stop offset="72%" stopColor="#c42c22" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#c42c22" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="35" fill={`url(#redstar-${code})`} />
          <circle cx="40" cy="40" r="16" fill="#ff965a" opacity="0.85" />
          <circle cx="40" cy="40" r="9" fill="#fff0d4" />
        </svg>
      );

    case 'alpha_centauri':
      return (
        <svg className={cls} viewBox="0 0 88 80" aria-hidden="true">
          <circle cx="34" cy="42" r="24" fill="#ffd12d" opacity="0.22" />
          <circle cx="34" cy="42" r="12" fill="#ffd12d" />
          <circle cx="58" cy="34" r="16" fill="#f46c34" opacity="0.24" />
          <circle cx="58" cy="34" r="8" fill="#ffb36b" />
          <ellipse cx="46" cy="39" rx="30" ry="12" fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 5" transform="rotate(-14 46 39)" />
        </svg>
      );

    case 'sirius':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="34" fill="#14b4e4" opacity="0.2" />
          <path d="M40 8 L45 35 L72 40 L45 45 L40 72 L35 45 L8 40 L35 35 Z" fill="#dff6ff" opacity="0.92" />
          <circle cx="40" cy="40" r="10" fill="#ffffff" />
        </svg>
      );

    case 'trappist_1':
      return (
        <svg className={cls} viewBox="0 0 96 80" aria-hidden="true">
          <ellipse cx="48" cy="40" rx="40" ry="14" fill="none" stroke="rgba(255,209,45,0.22)" strokeWidth="1" />
          <ellipse cx="48" cy="40" rx="28" ry="9" fill="none" stroke="rgba(20,180,228,0.28)" strokeWidth="1" />
          <circle cx="48" cy="40" r="10" fill="#f46c34" />
          <circle cx="22" cy="42" r="3" fill="#b4bce6" />
          <circle cx="32" cy="33" r="3.4" fill="#14b4e4" />
          <circle cx="64" cy="47" r="3.6" fill="#ffd12d" />
          <circle cx="77" cy="36" r="2.8" fill="#d97a54" />
        </svg>
      );

    case 'kepler_186f':
    case 'kepler_452b':
    case 'proxima_b':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <radialGradient id={`exo-${code}`} cx="34%" cy="30%" r="72%">
              <stop offset="0%" stopColor={code === 'kepler_186f' ? '#f4844a' : code === 'kepler_452b' ? '#4de0c5' : '#9cc8ff'} />
              <stop offset="60%" stopColor={code === 'kepler_186f' ? '#8b3a2e' : code === 'kepler_452b' ? '#147a8c' : '#2c4a7d'} />
              <stop offset="100%" stopColor="#0f1726" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="31" fill={code === 'kepler_186f' ? '#f46c34' : '#14b4e4'} opacity="0.16" />
          <circle cx="40" cy="40" r="23" fill={`url(#exo-${code})`} />
          <path d="M22 38c10-6 26-2 36 4" stroke="rgba(255,255,255,0.28)" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="40" cy="40" r="23" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        </svg>
      );

    /* ============ Category 3: Galactic Wonders ============ */
    case 'orion_nebula':
    case 'eagle_nebula':
    case 'crab_nebula':
    case 'helix_nebula':
      return (
        <svg className={cls} viewBox="0 0 88 80" aria-hidden="true">
          <defs>
            <radialGradient id={`neb-${code}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={code === 'eagle_nebula' ? '#ffd12d' : code === 'helix_nebula' ? '#14b4e4' : '#ff9f6e'} stopOpacity="0.92" />
              <stop offset="48%" stopColor={code === 'crab_nebula' ? '#14b4e4' : code === 'helix_nebula' ? '#f46c34' : '#c42c22'} stopOpacity="0.58" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="44" cy="40" rx="38" ry="26" fill={`url(#neb-${code})`} transform="rotate(-12 44 40)" />
          {code === 'helix_nebula' ? (
            <circle cx="44" cy="40" r="10" fill="#0a0a0a" opacity="0.6" stroke="#14b4e4" strokeWidth="2.5" />
          ) : (
            <>
              <circle cx="38" cy="36" r="2.2" fill="#fff" />
              <circle cx="52" cy="44" r="1.8" fill="#ffd12d" />
              <circle cx="46" cy="30" r="1.5" fill="#14b4e4" />
            </>
          )}
        </svg>
      );

    case 'pleiades':
    case 'omega_centauri':
      return (
        <svg className={cls} viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="28" fill={code === 'pleiades' ? '#14b4e4' : '#ffd12d'} opacity="0.16" />
          {[
            [28, 30, 3.4], [46, 26, 2.8], [52, 42, 3.8], [34, 48, 3.2],
            [40, 38, 4.2], [24, 44, 1.9], [56, 30, 2.1], [42, 56, 2.2],
          ].map(([cx, cy, r], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill={code === 'pleiades' ? '#cdeeff' : '#fff0b8'}
            />
          ))}
        </svg>
      );

    case 'sagittarius_a':
    case 'galactic_center':
      return (
        <svg className={cls} viewBox="0 0 92 80" aria-hidden="true">
          <defs>
            <radialGradient id={`bh-${code}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#050505" />
              <stop offset="34%" stopColor="#050505" />
              <stop offset="46%" stopColor="#ffd12d" stopOpacity="0.95" />
              <stop offset="68%" stopColor="#f46c34" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="46" cy="40" r="36" fill={`url(#bh-${code})`} />
          <ellipse cx="46" cy="40" rx="34" ry="8" fill="none" stroke="rgba(255,209,45,0.72)" strokeWidth="2.2" transform="rotate(-14 46 40)" />
          <circle cx="46" cy="40" r="12" fill="#050505" stroke="rgba(255,209,45,0.9)" strokeWidth="1.4" />
        </svg>
      );

    /* ============ Category 4: Beyond the Galaxy ============ */
    case 'andromeda':
    case 'triangulum':
    case 'whirlpool':
    case 'sombrero':
    case 'centaurus_a':
    case 'lmc':
      return (
        <svg className={cls} viewBox="0 0 96 80" aria-hidden="true">
          <defs>
            <radialGradient id={`gal-${code}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7d6" />
              <stop offset="30%" stopColor={code === 'sombrero' ? '#ffd12d' : '#14b4e4'} stopOpacity="0.72" />
              <stop offset="68%" stopColor={code === 'centaurus_a' ? '#f46c34' : '#3a4bd6'} stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            cx="48"
            cy="40"
            rx="40"
            ry={code === 'sombrero' ? 11 : 20}
            fill={`url(#gal-${code})`}
            transform={`rotate(${code === 'sombrero' ? -8 : -20} 48 40)`}
          />
          <ellipse
            cx="48"
            cy="40"
            rx="28"
            ry={code === 'sombrero' ? 5 : 10}
            fill="none"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="1.5"
            transform={`rotate(${code === 'sombrero' ? -8 : -20} 48 40)`}
          />
          <circle cx="48" cy="40" r={code === 'sombrero' ? 8 : 5.5} fill="#fff7d6" opacity="0.92" />
        </svg>
      );

    case 'virgo_cluster':
      return (
        <svg className={cls} viewBox="0 0 92 80" aria-hidden="true">
          <circle cx="46" cy="40" r="32" fill="#14b4e4" opacity="0.12" />
          <ellipse cx="32" cy="30" rx="11" ry="4.5" fill="#ffd12d" opacity="0.7" transform="rotate(-22 32 30)" />
          <ellipse cx="60" cy="34" rx="12" ry="5" fill="#14b4e4" opacity="0.65" transform="rotate(16 60 34)" />
          <ellipse cx="46" cy="52" rx="13" ry="5" fill="#f46c34" opacity="0.6" transform="rotate(-8 46 52)" />
          <circle cx="44" cy="34" r="3" fill="#fff" />
        </svg>
      );

    case 'observable_universe':
      return (
        <svg className={cls} viewBox="0 0 92 88" aria-hidden="true">
          <defs>
            <radialGradient id="univ-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7d6" />
              <stop offset="28%" stopColor="#ffd12d" stopOpacity="0.85" />
              <stop offset="56%" stopColor="#14b4e4" stopOpacity="0.55" />
              <stop offset="82%" stopColor="#f46c34" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="46" cy="44" r="38" fill="url(#univ-glow)" />
          <circle cx="46" cy="44" r="28" fill="none" stroke="rgba(255,209,45,0.55)" strokeWidth="1.4" strokeDasharray="3 4" />
          <circle cx="46" cy="44" r="18" fill="none" stroke="rgba(20,180,228,0.6)" strokeWidth="1.4" />
          <circle cx="46" cy="44" r="6" fill="#ffffff" />
        </svg>
      );
  }
}
