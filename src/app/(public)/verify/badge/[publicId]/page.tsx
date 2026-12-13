import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getPublicBadge } from '../../../../../server/api.ts';
import { PUBLIC_ID_PATTERN } from '../../../../../contracts/index.ts';
import { getT } from '../../../../../i18n/server.ts';
import { formatDateOnly } from '../../../../../view-models/format.ts';
import { BadgeIcon } from '../../../../../components/BadgeIcon.tsx';
import type { BadgeIconKey } from '../../../../../server/achievements/catalog.ts';

/*
 * Public badge verification (linked from LinkedIn). Same privacy rules as /verify/[publicId]:
 * unknown, malformed, revoked and hidden-profile ids all give the same 404 with no identity in the
 * body or metadata; rendered per request, never cached.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('verify.title'), robots: { index: false, follow: false } };
}

export default async function VerifyBadgePage({ params }: { params: Promise<{ publicId: string }> }) {
  await connection();
  const { publicId } = await params;
  let badge = null;
  if (PUBLIC_ID_PATTERN.test(publicId)) {
    try { badge = await getPublicBadge(publicId); } catch (e) {
      const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : 'unexpected';
      console.error('[verify-badge] lookup failed', code);
    }
  }
  if (!badge) notFound();
  const { locale, t } = await getT();
  return (
    <article className="card narrow stack" aria-labelledby="verify-title" data-testid="verify-badge">
      <p className="muted small">{t('verify.title')}</p>
      <div className="verify-badge__head">
        <BadgeIcon icon={badge.icon as BadgeIconKey} />
        <h1 id="verify-title">{locale === 'ro' ? badge.titleRo : badge.titleEn}</h1>
      </div>
      <p className="alert alert--success">{t('verify.verified', { issuer: badge.issuer })}</p>
      <p>{locale === 'ro' ? badge.descriptionRo : badge.descriptionEn}</p>
      <dl className="details">
        <dt>{t('verify.holder')}</dt><dd>{badge.displayName}</dd>
        <dt>{t('verify.badge')}</dt><dd>{locale === 'ro' ? badge.nameRo : badge.nameEn}</dd>
        <dt>{t('verify.issueDate')}</dt><dd>{formatDateOnly(badge.issueDate, locale)}</dd>
        <dt>{t('verify.issuer')}</dt><dd>{badge.issuer}</dd>
        <dt>{t('verify.publicId')}</dt><dd><code>{badge.publicId}</code></dd>
      </dl>
    </article>
  );
}
