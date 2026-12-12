import 'server-only';
import { isDomainError, type ActionResult } from '../../contracts/index.ts';

/**
 * Runs a facade call and converts failures into a stable error code for the client.
 * Unexpected errors are logged without input payloads and reported as TEMPORARY_FAILURE.
 */
export async function run<T>(name: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (isDomainError(e)) return { ok: false, code: e.code };
    console.error(`[action ${name}] unexpected failure`, e instanceof Error ? e.name : typeof e);
    return { ok: false, code: 'TEMPORARY_FAILURE' };
  }
}
