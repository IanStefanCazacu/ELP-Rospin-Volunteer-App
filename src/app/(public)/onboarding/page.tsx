import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccountStatus } from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../_lib/load.ts';
import { ErrorState } from '../../../components/ErrorState.tsx';
import { SignOutButton } from '../../../components/SignOutButton.tsx';
import { OnboardingForm } from '../../../components/OnboardingForm.tsx';
import { todayInBusinessZone } from '../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('onboarding.title') };
}

export default async function OnboardingPage() {
  const { t } = await getT();
  const status = await load(getAccountStatus);
  if (!status.ok) {
    redirectForSessionCode(status.code);
    return <ErrorState code={status.code} t={t} retryHref="/onboarding" />;
  }
  if (status.data === null) redirect('/sign-in');
  if (status.data.onboardingStatus === 'ACTIVE') redirect('/dashboard');

  if (status.data.onboardingStatus === 'BLOCKED_CONSENT') {
    return (
      <section className="card narrow stack" aria-labelledby="blocked-title" data-testid="onboarding-blocked">
        <h1 id="blocked-title">{t('onboarding.blockedTitle')}</h1>
        <p>{t('onboarding.blockedBody')}</p>
        <p className="muted">{t('onboarding.blockedNext')}</p>
        <SignOutButton t={t} />
      </section>
    );
  }

  return (
    <section className="card narrow stack" aria-labelledby="onboarding-title">
      <h1 id="onboarding-title">{t('onboarding.title')}</h1>
      <p>{t('onboarding.intro')}</p>
      <OnboardingForm max={todayInBusinessZone()} />
      <div className="alert alert--info">
        <p>{t('onboarding.under16')}</p>
        <p>{t('onboarding.privateNote')}</p>
      </div>
      <SignOutButton t={t} />
    </section>
  );
}
