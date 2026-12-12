import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getPublicCredential } from '../../../../server/api.ts';
import { PUBLIC_ID_PATTERN, type PublicCredentialDTO } from '../../../../contracts/index.ts';
import { getT } from '../../../../i18n/server.ts';
import { formatDateOnly, pickLocalized } from '../../../../view-models/format.ts';

/*
 * Public verification (plan §8). Privacy rules:
 * - Unknown, hidden and malformed IDs — and lookup failures — all call notFound(): same generic
 *   body and the same 404 status, with no identity anywhere (body, <title>, metadata, OG, JSON-LD).
 * - Rendered per request: `dynamic = 'force-dynamic'` + `await connection()` (Next 16 without Cache
 *   Components). Next sends `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`
 *   for dynamically rendered pages; O is asked to pin it explicitly via next.config headers().
 */
export const dynamic = 'force-dynamic';

// Metadata is generic and never derived from the credential.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('verify.title'), robots: { index: false, follow: false } };
}

async function lookup(publicId: string): Promise<PublicCredentialDTO | null> {
  if (!PUBLIC_ID_PATTERN.test(publicId)) return null;
  try {
    return await getPublicCredential(publicId);
  } catch (e) {
    // Same response as "unknown". Log only the error type — never the ID or any identity.
    const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : 'unexpected';
    console.error('[verify] lookup failed', code);
    return null;
  }
}

export default async function VerifyPage({ params }: { params: Promise<{ publicId: string }> }) {
  await connection();
  const { publicId } = await params;
  const credential = await lookup(publicId);
  if (!credential) notFound();

  const { locale, t } = await getT();
  const title = locale === 'ro' ? credential.titleRo : credential.titleEn;
  return (
    <article className="card narrow stack" aria-labelledby="verify-title" data-testid="verify-credential">
      <p className="muted small">{t('verify.title')}</p>
      <h1 id="verify-title">{title}</h1>
      <p className="alert alert--success">{t('verify.verified', { issuer: credential.issuer })}</p>
      <dl className="details">
        <dt>{t('verify.holder')}</dt>
        <dd>{credential.displayName}</dd>
        <dt>{t('verify.level')}</dt>
        <dd>{t('dashboard.levelLabel', { number: credential.issuedLevelNumber, label: pickLocalized(credential, 'issuedLevelLabel', locale) })}</dd>
        <dt>{t('verify.issueDate')}</dt>
        <dd>{formatDateOnly(credential.issueDate, locale)}</dd>
        <dt>{t('verify.issuer')}</dt>
        <dd>{credential.issuer}</dd>
        <dt>{t('verify.publicId')}</dt>
        <dd><code>{credential.publicId}</code></dd>
      </dl>
    </article>
  );
}
