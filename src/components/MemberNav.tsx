'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

export function MemberNav({ isAdmin }: { isAdmin: boolean }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const items = [
    { href: '/dashboard', label: t('dashboard') },
    { href: '/events', label: t('events') },
    { href: '/leaderboard', label: t('leaderboard') },
    { href: '/settings/accounts', label: t('accounts') },
    { href: '/settings/privacy', label: t('privacy') },
    ...(isAdmin ? [{ href: '/admin', label: t('admin') }] : []),
  ];
  return (
    <ul>
      {items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} aria-current={pathname === i.href || pathname.startsWith(`${i.href}/`) ? 'page' : undefined}>{i.label}</Link>
        </li>
      ))}
    </ul>
  );
}
