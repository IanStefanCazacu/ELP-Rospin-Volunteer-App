import type { Metadata } from 'next';
import { getOwnProfileSettings, getOwnShareableBadges } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { VisibilityToggle } from '../../../../components/VisibilityToggle.tsx';
import { BadgeLinkedInPanel } from '../../../../components/BadgeLinkedInPanel.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('nav.privacy') };
}

/** "Profile" tab: profile visibility (privacy) and adding earned badges to LinkedIn. */
export default async function ProfilePage() {
  const { t } = await getT();
  const [settings, badges] = await Promise.all([load(getOwnProfileSettings), load(getOwnShareableBadges)]);
  if (!settings.ok) {
    redirectForSessionCode(settings.code);
    return <ErrorState code={settings.code} t={t} retryHref="/settings/privacy" />;
  }
  return (
    <div className="stack narrow">
      <h1>{t('nav.privacy')}</h1>
      <section className="card stack" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">{t('privacy.title')}</h2>
        <p>{t('privacy.intro')}</p>
        <VisibilityToggle initialPublic={settings.data.profilePublic} />
        <div className="alert alert--info">
          <p>{t('privacy.hiddenEffect')}</p>
          <p>{t('privacy.cannotErase')}</p>
          <p>{t('privacy.minorsNote')}</p>
        </div>
      </section>
      <section className="card stack" aria-labelledby="badge-share-heading">
        <h2 id="badge-share-heading">{t('badgeShare.title')}</h2>
        <p>{t('badgeShare.intro')}</p>
        {badges.ok
          ? <BadgeLinkedInPanel data={badges.data} returnPath="/settings/privacy" />
          : <ErrorState code={badges.code} t={t} headingLevel={2} />}
      </section>
    </div>
  );
}
