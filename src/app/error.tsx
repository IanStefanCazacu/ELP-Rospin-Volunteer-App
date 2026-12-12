'use client';
import { useTranslations } from 'next-intl';

/** Last-resort boundary: generic translated message, never the raw error. */
export default function ErrorBoundary({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errors');
  return (
    <main id="main" className="site-main" tabIndex={-1}>
      <section className="alert alert--error narrow" role="alert">
        <h1>{t('title')}</h1>
        <p>{t('TEMPORARY_FAILURE')}</p>
        <button type="button" onClick={() => retry()}>{t('retry')}</button>
      </section>
    </main>
  );
}
