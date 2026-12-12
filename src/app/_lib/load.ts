import 'server-only';
import { redirect, unstable_rethrow } from 'next/navigation';
import { isDomainError, type DomainErrorCode } from '../../contracts/index.ts';

export type Loaded<T> = { ok: true; data: T } | { ok: false; code: DomainErrorCode };

/**
 * Runs a facade read and converts failures into a stable error code for rendering.
 * Framework control flow (redirect/notFound/dynamic bailout) is re-thrown untouched.
 * Unexpected errors are logged by type name only (no payloads, no identities).
 */
export async function load<T>(fn: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e);
    if (isDomainError(e)) return { ok: false, code: e.code };
    console.error('[page] unexpected read failure', e instanceof Error ? e.name : typeof e);
    return { ok: false, code: 'TEMPORARY_FAILURE' };
  }
}

/** Session-state codes become navigation instead of an error panel. */
export function redirectForSessionCode(code: DomainErrorCode): void {
  if (code === 'UNAUTHENTICATED') redirect('/sign-in');
  if (code === 'ONBOARDING_REQUIRED') redirect('/onboarding');
}
