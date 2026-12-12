import 'server-only';
import type { Tx } from './db.ts';

/**
 * Appends an AuditLog row INSIDE the caller's transaction (brief: audit in the same transaction
 * as the action). Never call with the root client for a success audit. `details` must not hold
 * secrets, tokens, provider codes, email addresses or birth dates.
 */
export async function writeAudit(
  tx: Tx,
  entry: { actorId: string | null; action: string; entity: string; entityId: string; details?: Record<string, unknown> },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      details: (entry.details ?? {}) as object,
    },
  });
}
