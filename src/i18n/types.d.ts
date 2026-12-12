import type ro from '../../messages/ro.json';
import type { AppLocale } from './config.ts';

// Type-safe message keys for next-intl / use-intl (RO catalog is the source of truth).
declare module 'next-intl' {
  interface AppConfig {
    Locale: AppLocale;
    Messages: typeof ro;
  }
}
