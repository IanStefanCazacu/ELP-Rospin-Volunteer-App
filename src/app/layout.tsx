import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';
import { getT, messagesFor } from '../i18n/server.ts';
import { IntlProvider } from '../components/IntlProvider.tsx';
import { LanguageSwitch } from '../components/LanguageSwitch.tsx';

// Generic metadata only — no identity ever appears here (pages may override the title).
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { default: t('meta.title'), template: `%s · ${t('common.brand')}` },
    description: t('meta.description'),
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0a0f24' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading the locale cookie makes every route render per request (no prerendered user data).
  const { locale, t } = await getT();
  return (
    <html lang={locale}>
      <body>
        <a className="skip-link" href="#main">{t('common.skipToContent')}</a>
        <header className="site-header">
          <div className="site-header__inner">
            <Link href="/" className="brand">
              <span className="brand__mark" aria-hidden="true" />
              <span>{t('common.brand')}</span>
              <span className="brand__tagline">{t('common.tagline')}</span>
            </Link>
            <LanguageSwitch locale={locale} t={t} />
          </div>
        </header>
        <IntlProvider locale={locale} messages={messagesFor(locale)}>
          {children}
        </IntlProvider>
      </body>
    </html>
  );
}
