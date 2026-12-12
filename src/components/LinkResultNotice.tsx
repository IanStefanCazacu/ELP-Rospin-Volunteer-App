import type { ServerT } from '../i18n/server.ts';
import type { LinkResult } from '../view-models/errors.ts';

/** Outcome of B's explicit-link callback (`?link=ok|<code>`); never renders the raw value. */
export function LinkResultNotice({ result, t }: { result: LinkResult | null; t: ServerT }) {
  if (!result) return null;
  if (result.ok) {
    return <p className="alert alert--success" role="status" data-testid="link-result">{t('link.ok')}</p>;
  }
  return (
    <div className="alert alert--error" role="alert" data-testid="link-result">
      <h2>{t('link.errorHeading')}</h2>
      <p>{t(`link.errors.${result.key}`)}</p>
    </div>
  );
}
