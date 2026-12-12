import Link from 'next/link';
import type { DomainErrorCode } from '../contracts/index.ts';
import type { ServerT } from '../i18n/server.ts';

/** Translated error panel for server-rendered pages. Never shows raw error text. */
export function ErrorState({ code, t, retryHref, headingLevel = 1 }: {
  code: DomainErrorCode; t: ServerT; retryHref?: string; headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className="alert alert--error" role="alert" data-error-code={code}>
      <Heading>{t('errors.title')}</Heading>
      <p>{t(`errors.${code}`)}</p>
      {retryHref ? <p><Link href={retryHref}>{t('errors.retry')}</Link></p> : null}
    </section>
  );
}
