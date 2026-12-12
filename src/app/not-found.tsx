import Link from 'next/link';
import { getT } from '../i18n/server.ts';

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main id="main" className="site-main" tabIndex={-1}>
      <section className="card narrow">
        <h1>{t('notFound.title')}</h1>
        <p>{t('notFound.body')}</p>
        <p><Link href="/">{t('notFound.home')}</Link></p>
      </section>
    </main>
  );
}
