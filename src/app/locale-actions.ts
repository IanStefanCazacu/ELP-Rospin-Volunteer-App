'use server';
/** UI language preference only (no domain data). Stores the locale cookie; the page re-renders. */
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, isLocale } from '../i18n/config.ts';

export async function setLocaleAction(formData: FormData): Promise<void> {
  const value = formData.get('locale');
  if (!isLocale(value)) return;
  (await cookies()).set(LOCALE_COOKIE, value, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production' && (process.env.APP_ORIGIN ?? '').startsWith('https:'),
  });
}
