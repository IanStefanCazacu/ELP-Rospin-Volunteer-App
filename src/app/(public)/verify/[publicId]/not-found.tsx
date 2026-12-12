import { getT } from '../../../../i18n/server.ts';

/** The single generic "unavailable" response for unknown, hidden and malformed IDs. */
export default async function VerifyUnavailable() {
  const { t } = await getT();
  return (
    <section className="card narrow" aria-labelledby="verify-unavailable" data-testid="verify-unavailable">
      <p className="muted small">{t('verify.title')}</p>
      <h1 id="verify-unavailable">{t('verify.unavailableTitle')}</h1>
      <p>{t('verify.unavailableBody')}</p>
    </section>
  );
}
