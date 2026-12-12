/** Roles an account may hold and still sign in with a personal code. */
const CODE_ROLES = new Set(['VOLUNTAR', 'PARTICIPANT']);

/**
 * Whether an account may sign in with a personal code: created by a manager (contact row) and no
 * role beyond VOLUNTAR/PARTICIPANT. Linking Google/LinkedIn does not change it.
 */
export function codeEligible(target: { hasContact: boolean; roles: readonly string[] }): boolean {
  return target.hasContact && target.roles.every((r) => CODE_ROLES.has(r));
}
