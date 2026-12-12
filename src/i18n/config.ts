/** Locale configuration (UI preference only; no i18n routing). Romanian is the default. */
export const LOCALES = ['ro', 'en'] as const;
export type AppLocale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: AppLocale = 'ro';
/** Same cookie name next-intl uses by default, so a later switch to its routing stays compatible. */
export const LOCALE_COOKIE = 'NEXT_LOCALE';
/** Dates are presented in the documented business calendar. */
export const UI_TIME_ZONE = 'Europe/Bucharest';

export function isLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): AppLocale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** BCP 47 tag for Intl formatters. */
export function intlTag(locale: AppLocale): string {
  return locale === 'ro' ? 'ro-RO' : 'en-GB';
}
