import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccountStatus } from '../../../server/api.ts';
import { getT } from '../../../i18n/server.ts';
import { load } from '../../_lib/load.ts';
import { signInErrorKey } from '../../../view-models/errors.ts';
import { DebugSkipLogin } from './DebugSkipLogin.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('signIn.title') };
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t } = await getT();
  const errorKey = signInErrorKey(await searchParams);

  // Already signed in (and no error to show) → let "/" route by state. A failed lookup just shows the page.
  if (!errorKey) {
    const status = await load(getAccountStatus);
    if (status.ok && status.data) redirect('/');
  }

  return (
    <section className="card narrow stack" aria-labelledby="sign-in-title">
      <h1 id="sign-in-title">{t('signIn.title')}</h1>
      <p>{t('signIn.intro')}</p>
      {errorKey ? (
        <div className="alert alert--error" role="alert" data-testid="sign-in-error">
          <h2>{t('signIn.errorHeading')}</h2>
          <p>{t(`signIn.errors.${errorKey}`)}</p>
        </div>
      ) : null}
      <div className="stack">
        {/* Full-page navigation to worker B's route handlers (not fetch, not client routing). */}
        <a className="button button--primary button--block" href="/api/auth/signin/google" data-testid="sign-in-google">
          {t('signIn.google')}
        </a>
        <a className="button button--block" href="/api/auth/signin/linkedin" data-testid="sign-in-linkedin">
          {t('signIn.linkedin')}
        </a>
        <DebugSkipLogin />
      </div>
      <p className="muted small">{t('signIn.note')}</p>
    </section>
  );
}
