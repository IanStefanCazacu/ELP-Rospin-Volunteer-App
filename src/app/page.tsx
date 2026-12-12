import { redirect } from 'next/navigation';
import { getAccountStatus } from '../server/api.ts';
import { getT } from '../i18n/server.ts';
import { load } from './_lib/load.ts';
import { ErrorState } from '../components/ErrorState.tsx';

/** Routes by account state: signed out → sign-in; onboarding pending/blocked → onboarding; else dashboard. */
export default async function Home() {
  const status = await load(getAccountStatus);
  if (status.ok) {
    if (status.data === null) redirect('/sign-in');
    if (status.data.onboardingStatus !== 'ACTIVE') redirect('/onboarding');
    redirect('/dashboard');
  }
  const { t } = await getT();
  return (
    <main id="main" className="site-main" tabIndex={-1}>
      <ErrorState code={status.code} t={t} retryHref="/" />
    </main>
  );
}
