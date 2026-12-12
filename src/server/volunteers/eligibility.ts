/** Roles an account may hold and still be signed in with a one-time code. */
const CODE_ROLES = new Set(['VOLUNTAR', 'PARTICIPANT']);

/** Why a code may (not) be issued for an account; shared by the service and the event page. */
export function codeEligible(target: {
  hasContact: boolean; identityCount: number; roles: readonly string[];
}): boolean {
  return target.hasContact && target.identityCount === 0 && target.roles.every((r) => CODE_ROLES.has(r));
}
