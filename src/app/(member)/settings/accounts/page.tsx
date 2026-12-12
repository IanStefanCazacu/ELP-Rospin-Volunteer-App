import type { Metadata } from 'next';
import { getAccountStatus } from '../../../../server/api.ts';
import { PROVIDERS } from '../../../../contracts/index.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { ConnectLinkedInButton } from '../../../../components/ConnectLinkedInButton.tsx';
import { linkResult } from '../../../../view-models/errors.ts';
import { LinkResultNotice } from '../../../../components/LinkResultNotice.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('accounts.title') };
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t } = await getT();
  const query = await searchParams;
  const link = linkResult(query.link);
  const welcomeCode = query.welcome === 'code';
  const status = await load(getAccountStatus);
  if (!status.ok) {
    redirectForSessionCode(status.code);
    return <ErrorState code={status.code} t={t} retryHref="/settings/accounts" />;
  }
  if (!status.data) return <ErrorState code="UNAUTHENTICATED" t={t} />;
  const linked = new Set(status.data.linkedProviders);

  return (
    <div className="stack narrow">
      <h1>{t('accounts.title')}</h1>
      <p>{t('accounts.intro')}</p>
      {welcomeCode && !link ? <p className="alert alert--info" role="status" data-testid="welcome-code">{t('accounts.welcomeCode')}</p> : null}
      <LinkResultNotice result={link} t={t} />
      <section className="card" aria-labelledby="providers-heading">
        <h2 id="providers-heading" className="visually-hidden">{t('accounts.listLabel')}</h2>
        <ul className="plain-list" data-testid="providers">
          {PROVIDERS.map((p) => (
            <li key={p} data-provider={p} data-linked={linked.has(p)}>
              <strong>{t(`accounts.${p}`)}</strong>{' '}
              {linked.has(p)
                ? <span className="tag tag--success">{t('accounts.linked')}</span>
                : <span className="tag">{t('accounts.notLinked')}</span>}
            </li>
          ))}
        </ul>
      </section>
      {!linked.has('linkedin') ? (
        <section className="card stack" aria-labelledby="connect-heading">
          <h2 id="connect-heading">{t('common.connectLinkedIn')}</h2>
          <p>{t('accounts.linkInfo')}</p>
          <ConnectLinkedInButton returnPath="/settings/accounts" />
        </section>
      ) : null}
      <p className="muted small">{t('accounts.noUnlink')}</p>
    </div>
  );
}
