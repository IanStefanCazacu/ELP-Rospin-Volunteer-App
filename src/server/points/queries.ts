import 'server-only';
/** Member read models (plan §9 getOwnDashboard / getOwnHistory). Minimal DTOs, ISO dates. */
import {
  DomainError, type BadgeDTO, type CredentialDTO, type DashboardDTO, type HistoryItemDTO, type HistoryPageDTO,
  type ProgressDTO,
} from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { balanceOf } from './ledger.ts';
import { loadLevels, progressDTO } from '../achievements/evaluate.ts';

export const HISTORY_PAGE_SIZE = 20;

export async function progressForUser(db: Db, userId: string): Promise<ProgressDTO> {
  const [balance, levels] = await Promise.all([balanceOf(db, userId), loadLevels(db)]);
  return progressDTO(balance, levels);
}

// ---- cursor: opaque base64url of [createdAt ISO, id]; strict validation on the way back in.

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify([createdAt.toISOString(), id])).toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    if (cursor.length > 200) throw new Error('long');
    const [iso, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown[];
    const createdAt = new Date(String(iso));
    if (typeof id !== 'string' || id.length > 64 || Number.isNaN(createdAt.getTime())) throw new Error('shape');
    return { createdAt, id };
  } catch {
    throw new DomainError('VALIDATION_FAILED', 'invalid cursor', { field: 'cursor' });
  }
}

export async function getHistory(db: Db, userId: string, cursor?: string, pageSize = HISTORY_PAGE_SIZE): Promise<HistoryPageDTO> {
  const after = cursor ? decodeCursor(cursor) : null;
  const rows = await db.pointTransaction.findMany({
    where: {
      userId,
      ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: pageSize + 1,
    select: {
      id: true, points: true, reason: true, source: true, sourceId: true, createdAt: true,
      reversedBy: { select: { correctionTransactionId: true } },
      correctionFor: { select: { originalTransactionId: true } },
    },
  });
  const page = rows.slice(0, pageSize);
  const items: HistoryItemDTO[] = page.map((r) => ({
    id: r.id, points: r.points, reason: r.reason, source: r.source, sourceId: r.sourceId,
    createdAt: r.createdAt.toISOString(),
    reversedByTransactionId: r.reversedBy?.correctionTransactionId ?? null,
    reversesTransactionId: r.correctionFor?.originalTransactionId ?? null,
  }));
  const last = page[page.length - 1];
  return { items, nextCursor: rows.length > pageSize && last ? encodeCursor(last.createdAt, last.id) : null };
}

export async function listBadges(db: Db, userId: string): Promise<BadgeDTO[]> {
  const rows = await db.userBadge.findMany({
    where: { userId }, orderBy: { issuedAt: 'asc' },
    select: { issuedAt: true, badge: { select: { code: true, labelRo: true, labelEn: true, descriptionRo: true, descriptionEn: true } } },
  });
  return rows.map((r) => ({ ...r.badge, issuedAt: r.issuedAt.toISOString() }));
}

/** Owner's own credentials (the dashboard). Private details only; public lookup is B's. */
export async function listOwnCredentials(db: Db, userId: string): Promise<CredentialDTO[]> {
  const [rows, linkedIn] = await Promise.all([
    db.credential.findMany({ where: { userId }, orderBy: { issuedAt: 'asc' } }),
    db.identity.findFirst({ where: { userId, provider: 'linkedin' }, select: { id: true } }),
  ]);
  return rows.map((c) => ({
    id: c.id, publicId: c.publicId, issuedAt: c.issuedAt.toISOString(),
    issuedLevelNumber: c.issuedLevelNumber, issuedLevelLabelRo: c.issuedLevelLabelRo, issuedLevelLabelEn: c.issuedLevelLabelEn,
    issuedThreshold: c.issuedThreshold, issuer: c.issuer, revoked: c.revokedAt !== null,
    verifyPath: `/verify/${c.publicId}`, ownerIsViewer: true, ownerHasLinkedIn: linkedIn !== null,
  }));
}

export async function getDashboard(db: Db, userId: string): Promise<DashboardDTO> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, branch: true, profileSettings: { select: { profilePublic: true } } },
  });
  if (!user) throw new DomainError('NOT_FOUND', 'user not found');
  const [progress, badges, credentials, history] = await Promise.all([
    progressForUser(db, userId), listBadges(db, userId), listOwnCredentials(db, userId), getHistory(db, userId),
  ]);
  return {
    user: { id: user.id, name: user.name, branch: user.branch },
    progress, badges, credentials, history,
    profilePublic: user.profileSettings?.profilePublic ?? false,
  };
}
