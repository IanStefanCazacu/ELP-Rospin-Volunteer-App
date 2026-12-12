'use client';
import { useTranslations } from 'next-intl';
import type { DomainErrorCode } from '../contracts/index.ts';

/** Translates an ActionResult error code on the client. */
export function useErrorMessage(): (code: DomainErrorCode) => string {
  const t = useTranslations('errors');
  return (code) => t(code);
}
