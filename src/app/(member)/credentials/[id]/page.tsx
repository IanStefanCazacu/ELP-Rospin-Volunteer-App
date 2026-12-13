import type { Metadata } from 'next';
import Link from 'next/link';
import { getPrivateCredential, linksArePublic } from '../../../../server/api.ts';
import { getT } from '../../../../i18n/server.ts';
import { load, redirectForSessionCode } from '../../../_lib/load.ts';
import { ErrorState } from '../../../../components/ErrorState.tsx';
import { CredentialSharePanel } from '../../../../components/CredentialSharePanel.tsx';
import { absoluteVerifyUrl, credentialReturnPath, sharingState } from '../../../../view-models/credential.ts';
import { linkResult } from '../../../../view-models/errors.ts';
import { LinkResultNotice } from '../../../../components/LinkResultNotice.tsx';
import { formatDate, pickLocalized } from '../../../../view-models/format.ts';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('credential.pageTitle') };
}

export default async function CredentialPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, t } = await getT();
  const { id } = await params;
  const link = linkResult((await searchParams).link);
  const res = id.length <= 64 ? await load(() => getPrivateCredential(id)) : ({ ok: false, code: 'NOT_FOUND' } as const);
  if (!res.ok) {
    redirectForSessionCode(res.code);
    return (
      <div className="stack">
        <ErrorState code={res.code} t={t} retryHref={res.code === 'TEMPORARY_FAILURE' ? credentialReturnPath(id) : undefined} />
        <p><Link href="/dashboard">{t('common.backToDashboard')}</Link></p>
      </div>
    );
  }
  const c = res.data;
  const levelLabel = pickLocalized(c, 'issuedLevelLabel', locale);
  const state = sharingState(c);
  const verifyUrl = absoluteVerifyUrl(c.verifyPath, process.env.APP_ORIGIN);

  return (
    <div className="stack">
      <p><Link href="/dashboard">{t('common.backToDashboard')}</Link></p>
      <article className="card stack" aria-labelledby="credential-title">
        <p className="muted small">{t('credential.pageTitle')}</p>
        <h1 id="credential-title">{t('credential.title', { number: c.issuedLevelNumber, label: levelLabel })}</h1>
        {c.revoked ? <p className="alert alert--warning">{t('credential.revokedNote')}</p> : null}
        <dl className="details">
          <dt>{t('credential.issuedLevel')}</dt>
          <dd data-testid="issued-level">{t('dashboard.levelLabel', { number: c.issuedLevelNumber, label: levelLabel })}</dd>
          <dt>{t('credential.issuedOn')}</dt>
          <dd>{formatDate(c.issuedAt, locale)}</dd>
          <dt>{t('credential.issuer')}</dt>
          <dd>{c.issuer}</dd>
          <dt>{t('credential.publicId')}</dt>
          <dd><code>{c.publicId}</code></dd>
          {verifyUrl ? (
            <>
              <dt>{t('credential.verifyLink')}</dt>
              <dd><a href={c.verifyPath}>{verifyUrl}</a></dd>
            </>
          ) : null}
        </dl>
        <p className="muted small">{t('dashboard.snapshotNote')}</p>
      </article>

      {state === 'viewer-not-owner' ? (
        <p className="alert alert--info" data-testid="admin-view">{t('credential.adminView')}</p>
      ) : state === 'revoked' ? null : (
        <section className="card stack" aria-labelledby="share-heading">
          <h2 id="share-heading">{t('credential.shareHeading')}</h2>
          <LinkResultNotice result={link} t={t} />
          {!linksArePublic() && <p className="alert alert--warning" role="note" data-testid="credential-share-local">{t('badgeShare.localWarning')}</p>}
          <CredentialSharePanel credentialId={c.id} initialState={state} returnPath={credentialReturnPath(c.id)} />
          <p className="muted small">{t('credential.privacyNote')}</p>
        </section>
      )}
    </div>
  );
}
