import type { Metadata, Viewport } from 'next';
import { Montserrat } from 'next/font/google';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';
import { getT, messagesFor } from '../i18n/server.ts';
import { IntlProvider } from '../components/IntlProvider.tsx';
import { LanguageSwitch } from '../components/LanguageSwitch.tsx';

const montserrat = Montserrat({
  subsets: ['latin', 'latin-ext'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-montserrat',
  display: 'swap',
});

// Generic metadata only — no identity ever appears here (pages may override the title).
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { default: t('meta.title'), template: `%s · ${t('common.brand')}` },
    description: t('meta.description'),
    icons: {
      icon: '/brand/rospin-mark.png',
      apple: '/brand/rospin-mark.png',
    },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0a0a0a' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading the locale cookie makes every route render per request (no prerendered user data).
  const { locale, t } = await getT();
  return (
    <html lang={locale} className={montserrat.variable}>
      <body className="app-shell">
        <a className="skip-link" href="#main">{t('common.skipToContent')}</a>
        <header className="site-header">
          <div className="site-header__inner">
            <Link href="/" className="brand" aria-label={`${t('common.brand')} — ${t('common.tagline')}`}>
              <img
                src="/brand/rospin-logo-white.png"
                alt="ROSPIN"
                className="brand__logo"
                width={150}
                height={45}
              />
              <span className="brand__divider" aria-hidden="true" />
              <span className="brand__tagline">{t('common.tagline')}</span>
            </Link>
            <LanguageSwitch locale={locale} t={t} />
          </div>
        </header>
        <div className="app-shell__content">
          <IntlProvider locale={locale} messages={messagesFor(locale)}>
            {children}
          </IntlProvider>
        </div>
        <footer className="site-footer">
          <div className="site-footer__inner">
            <div className="site-footer__brand">
              <img
                src="/brand/rospin-mark.png"
                alt=""
                aria-hidden="true"
                className="site-footer__mark"
                width={22}
                height={22}
              />
              <span>ROSPIN — Romanian Space Initiative</span>
            </div>
            <a
              className="site-footer__link"
              href="https://www.rospin.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              rospin.org
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
