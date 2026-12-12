'use client';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import type { AppLocale } from '../i18n/config.ts';
import { UI_TIME_ZONE } from '../i18n/config.ts';
import type ro from '../../messages/ro.json';

/** Client-side next-intl provider; locale and messages are passed explicitly (no plugin needed). */
export function IntlProvider({ locale, messages, children }: { locale: AppLocale; messages: typeof ro; children: ReactNode }) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={UI_TIME_ZONE}>
      {children}
    </NextIntlClientProvider>
  );
}
