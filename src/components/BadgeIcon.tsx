'use client';

import type { BadgeIconKey } from '../server/achievements/catalog.ts';

export function BadgeIcon({ icon, className = '' }: { icon: BadgeIconKey; className?: string }) {
  const props = {
    className: `badge-svg ${className}`.trim(),
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (icon) {
    case 'calendar':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
          <path d="M9 15l2 2 4-4" />
        </svg>
      );
    case 'flame':
      return (
        <svg {...props}>
          <path d="M12 2c1.5 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.2-4.5 2.5-6 0 2 1.2 3 2.5 3-1-2.5 0-5 0-7z" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      );
    case 'sunrise':
      return (
        <svg {...props}>
          <path d="M12 3v3M5.6 6.6l2.1 2.1M18.4 6.6l-2.1 2.1M3 15h18M6 19h12" />
          <path d="M8 15a4 4 0 0 1 8 0" />
        </svg>
      );
    case 'moon':
      return (
        <svg {...props}>
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
        </svg>
      );
    case 'rocket':
      return (
        <svg {...props}>
          <path d="M12 2c4 3 6 7 6 11l-3 3H9l-3-3c0-4 2-8 6-11z" />
          <circle cx="12" cy="10" r="1.8" />
          <path d="M9 16l-2 4M15 16l2 4M12 16v5" />
        </svg>
      );
    case 'planet':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="6" />
          <ellipse cx="12" cy="12" rx="10.5" ry="3.5" transform="rotate(-22 12 12)" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5" />
        </svg>
      );
    case 'star':
      return (
        <svg {...props}>
          <polygon points="12,2.5 14.9,8.5 21.5,9.4 16.7,14 17.9,20.5 12,17.3 6.1,20.5 7.3,14 2.5,9.4 9.1,8.5" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...props}>
          <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" />
          <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
        </svg>
      );
    case 'trophy':
      return (
        <svg {...props}>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
          <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v5M8 20h8" />
        </svg>
      );
    case 'crown':
      return (
        <svg {...props}>
          <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" />
          <path d="M5 20h14" />
        </svg>
      );
    case 'diamond':
      return (
        <svg {...props}>
          <polygon points="6,3 18,3 22,9 12,21 2,9" />
          <path d="M2 9h20M12 3l-3 6 3 12 3-12-3-6" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 2l8 3.5v6c0 5.2-3.4 9-8 10.5-4.6-1.5-8-5.3-8-10.5v-6L12 2z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'award':
      return (
        <svg {...props}>
          <circle cx="12" cy="9" r="6" />
          <path d="M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7" />
        </svg>
      );
    case 'gem':
      return (
        <svg {...props}>
          <polygon points="12,2 20,8 17,20 7,20 4,8" />
          <path d="M4 8h16M9 20l3-12 3 12" />
        </svg>
      );
  }
}
