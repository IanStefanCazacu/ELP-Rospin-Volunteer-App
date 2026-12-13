import { setLocaleAction } from '../app/locale-actions.ts';
import { LOCALES, type AppLocale } from '../i18n/config.ts';
import type { ServerT } from '../i18n/server.ts';

/** RO/EN switch: a plain form posting to a server action (works without client JS). */
export function LanguageSwitch({ locale, t }: { locale: AppLocale; t: ServerT }) {
  return (
    <div className="lang-switch-wrap">
      <span id="lang-switch-label" className="lang-switch__label">{t('locale.label')}</span>
      <form action={setLocaleAction} className="lang-switch" aria-labelledby="lang-switch-label">
        {LOCALES.map((l) => (
          <button
            key={l}
            type="submit"
            name="locale"
            value={l}
            lang={l}
            aria-pressed={l === locale}
            aria-label={l === 'ro' ? t('locale.roName') : t('locale.enName')}
            data-testid={`lang-${l}`}
          >
            {l === 'ro' ? t('locale.ro') : t('locale.en')}
          </button>
        ))}
      </form>
    </div>
  );
}
