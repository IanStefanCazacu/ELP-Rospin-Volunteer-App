import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getAccountStatus } from '../../server/api.ts';
import { getT } from '../../i18n/server.ts';
import { load, redirectForSessionCode } from '../_lib/load.ts';
import { MemberNav } from '../../components/MemberNav.tsx';
import { SignOutButton } from '../../components/SignOutButton.tsx';

/**
 * Signed-in area. Session state is enforced by the services; this layout only routes signed-out
 * and not-yet-active users and hides the admin entry for non-admins (cosmetic, not security).
 */
export default async function MemberLayout({ children }: { children: ReactNode }) {
  const { t } = await getT();
  const status = await load(getAccountStatus);
  if (status.ok) {
    if (status.data === null) redirect('/sign-in');
    if (status.data.onboardingStatus !== 'ACTIVE') redirect('/onboarding');
  } else {
    redirectForSessionCode(status.code);
  }
  const isAdmin = status.ok && status.data !== null && status.data.isAdmin;
  return (
    <>
      <nav className="site-nav" aria-label={t('nav.label')}>
        <div className="site-nav__inner">
          <MemberNav isAdmin={isAdmin} />
          <SignOutButton t={t} />
        </div>
      </nav>
      <main id="main" className="site-main" tabIndex={-1}>{children}</main>
    </>
  );
}
