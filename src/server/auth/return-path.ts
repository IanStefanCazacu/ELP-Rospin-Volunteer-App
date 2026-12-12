/**
 * Safe internal return paths (plan §7/§8). Only same-application relative paths survive; anything
 * that could become an open redirect (scheme, host, protocol-relative "//", backslashes, control
 * characters, encoded slashes/backslashes or dot-segments escaping the root) falls back.
 * Pure module: safe to import from tests and UI code.
 */
import { safeReturnPath } from '../../contracts/index.ts';

export function toSafeReturnPath(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  if (!safeReturnPath.safeParse(input).success) return fallback;
  // Encoded "/" or "\" could be decoded into "//host" or "/\host" by an intermediary.
  if (/%(2f|5c)/i.test(input)) return fallback;
  // Resolve against a dummy origin: the result must stay on that origin and keep a single leading "/".
  try {
    const base = 'http://return.invalid';
    const u = new URL(input, base);
    if (u.origin !== base) return fallback;
    const normalized = `${u.pathname}${u.search}`;
    if (!normalized.startsWith('/') || normalized.startsWith('//')) return fallback;
    return normalized;
  } catch {
    return fallback;
  }
}

/** Appends query parameters to an already-safe internal path. */
export function withQuery(path: string, params: Record<string, string>): string {
  const u = new URL(path, 'http://return.invalid');
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return `${u.pathname}${u.search}`;
}
