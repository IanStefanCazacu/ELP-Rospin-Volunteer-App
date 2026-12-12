import 'server-only';
import { cookies } from 'next/headers';
import { createTranslator } from 'next-intl';
import ro from '../../messages/ro.json';
import en from '../../messages/en.json';
import { LOCALE_COOKIE, UI_TIME_ZONE, resolveLocale, type AppLocale } from './config.ts';

/**
 * Plugin-free next-intl setup ("without i18n routing"): the locale comes from a cookie
 * (default `ro`), messages are loaded here and handed to the client provider explicitly.
 * This needs no `next.config.ts` change.
 */
const CATALOGS = { ro, en } as const;

export type Messages = typeof ro;

export function messagesFor(locale: AppLocale): Messages {
  return CATALOGS[locale] as Messages;
}

/** Reads the locale cookie; reading it makes the route dynamic (per-request rendering). */
export async function getLocale(): Promise<AppLocale> {
  const store = await cookies();
  return resolveLocale(store.get(LOCALE_COOKIE)?.value);
}

/** Translator for server components. */
export async function getT() {
  const locale = await getLocale();
  return {
    locale,
    t: createTranslator({ locale, messages: messagesFor(locale), timeZone: UI_TIME_ZONE }),
  };
}

export type ServerT = Awaited<ReturnType<typeof getT>>['t'];
