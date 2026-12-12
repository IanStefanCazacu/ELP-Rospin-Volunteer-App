/**
 * Idempotency keys and award payload checks (plan §6, invariants 4, 5 and 8).
 * Pure functions: no database access, safe to unit-test in isolation.
 */
import {
  DomainError, ID_PATTERN, MAX_ABS_POINTS, POINT_SOURCES, REVERSAL_KEY_PREFIX, REVERSAL_REASON,
  type PointSource,
} from '../../contracts/index.ts';
const KEY_MAX_LENGTH = 400;
const REASON_MAX_LENGTH = 500;

export function isPointSource(value: unknown): value is PointSource {
  return typeof value === 'string' && Object.hasOwn(POINT_SOURCES, value);
}

function assertId(name: string, value: unknown): asserts value is string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new DomainError('VALIDATION_FAILED', `${name} must match ${ID_PATTERN}`, { field: name });
  }
}

/**
 * Canonical award key, following the brief's `<source>:<id>:<user>` convention with the frozen
 * singular key prefix (source `events` -> `event:42:user_7`).
 * `sourceId` must identify one genuine occurrence (e.g. `launch-night-2026-03`), never a
 * generic activity type: the (userId, source, sourceId) uniqueness depends on it.
 */
export function awardKey(source: PointSource, sourceId: string, userId: string): string {
  if (!isPointSource(source)) throw new DomainError('VALIDATION_FAILED', 'unknown source', { field: 'source' });
  assertId('sourceId', sourceId);
  assertId('userId', userId);
  return `${POINT_SOURCES[source].keyPrefix}:${sourceId}:${userId}`;
}

/** Deterministic correction key: one full reversal per original award, so retries collapse. */
export function reversalKey(originalTransactionId: string, userId: string): string {
  assertId('originalTransactionId', originalTransactionId);
  assertId('userId', userId);
  return `${REVERSAL_KEY_PREFIX}:${originalTransactionId}:${userId}`;
}

/** The fields compared on replay (invariant 4). Order matters only for error reporting. */
export interface AwardPayload {
  userId: string;
  points: number;
  reason: string;
  source: string;
  sourceId: string;
}

export const PAYLOAD_FIELDS = ['userId', 'points', 'reason', 'source', 'sourceId'] as const;

/** Returns the names of fields that differ; empty means an identical replay. */
export function payloadDifferences(stored: AwardPayload, incoming: AwardPayload): string[] {
  return PAYLOAD_FIELDS.filter((f) => stored[f] !== incoming[f]);
}

/**
 * Validates the shape of `awardPoints` arguments before any database work.
 * `allowNegative` is only for the reversal path; positive awards never accept it.
 */
export function validateAwardArgs(
  args: AwardPayload & { idempotencyKey: string },
  { allowNegative = false }: { allowNegative?: boolean } = {},
): void {
  const { userId, points, reason, source, sourceId, idempotencyKey } = args;
  assertId('userId', userId);
  if (!Number.isSafeInteger(points) || points === 0 || Math.abs(points) > MAX_ABS_POINTS) {
    throw new DomainError('VALIDATION_FAILED', `points must be a nonzero integer within ±${MAX_ABS_POINTS}`, { field: 'points' });
  }
  if (points < 0 && !allowNegative) {
    throw new DomainError('VALIDATION_FAILED', 'negative points are only produced by a full reversal', { field: 'points' });
  }
  if (!isPointSource(source)) {
    throw new DomainError('VALIDATION_FAILED', 'unknown source', { field: 'source' });
  }
  if ((points < 0) !== (reason === REVERSAL_REASON)) {
    throw new DomainError('VALIDATION_FAILED', `negative rows, and only they, use reason ${REVERSAL_REASON}`, { field: 'reason' });
  }
  assertId('sourceId', sourceId);
  if (typeof reason !== 'string' || reason.trim() === '' || reason.length > REASON_MAX_LENGTH) {
    throw new DomainError('VALIDATION_FAILED', `reason must be 1-${REASON_MAX_LENGTH} characters`, { field: 'reason' });
  }
  if (typeof idempotencyKey !== 'string' || idempotencyKey === '' || idempotencyKey.length > KEY_MAX_LENGTH) {
    throw new DomainError('VALIDATION_FAILED', 'idempotencyKey is required', { field: 'idempotencyKey' });
  }
}
