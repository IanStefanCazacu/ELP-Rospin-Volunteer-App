import type { Metadata } from 'next';
import { getOwnProfileSettings } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { VisibilityToggle } from '../../../../components/VisibilityToggle.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('privacy.title') };
}

export default async function PrivacyPage() {
  const { t } = await getT();
  const settings = await load(getOwnProfileSettings);
  if (!settings.ok) {
    redirectForSessionCode(settings.code);
    return <ErrorState code={settings.code} t={t} retryHref="/settings/privacy" />;
  }
  return (
    <div className="stack narrow">
      <h1>{t('privacy.title')}</h1>
      <p>{t('privacy.intro')}</p>
      <section className="card" aria-label={t('privacy.title')}>
        <VisibilityToggle initialPublic={settings.data.profilePublic} />
      </section>
      <div className="alert alert--info">
        <p>{t('privacy.hiddenEffect')}</p>
        <p>{t('privacy.cannotErase')}</p>
        <p>{t('privacy.minorsNote')}</p>
      </div>
    </div>
  );
}
