import 'server-only';
import {
  DomainError, eventSettingsInput, importanceTierInput,
  type ActorContext, type EventAdminDTO, type EventSettingsDTO, type EventSettingsInput,
  type ImportanceTierDTO, type ImportanceTierInput,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { requireActiveAdmin } from '../points/reversal.ts';
import { lockActiveUser } from '../points/ledger.ts';
import { writeAudit } from '../audit.ts';
import { transaction } from './access.ts';
import { settingsDTO, tierDTO } from './dto.ts';

export async function readEventSettings(db: Db | Tx) {
  const row = await db.eventSettings.findUnique({ where: { id: 'events' } });
  if (!row) throw new DomainError('TEMPORARY_FAILURE', 'event settings have not been seeded');
  return row;
}

export async function getEventAdmin(db: Db, actor: ActorContext | null): Promise<EventAdminDTO> {
  requireActiveAdmin(actor);
  const [settings, tiers, users] = await Promise.all([
    readEventSettings(db), db.importanceTier.findMany({ orderBy: { multiplierBps: 'asc' } }),
    db.user.findMany({ where: { profileSettings: { onboardingStatus: 'ACTIVE' } }, take: 200,
      orderBy: { name: 'asc' }, select: { id: true, name: true, roles: { select: { role: true } } } }),
  ]);
  return { settings: settingsDTO(settings), tiers: tiers.map(tierDTO),
    users: users.map((u) => ({ id: u.id, name: u.name, isEventManager: u.roles.some((r) => r.role === 'EVENT_MANAGER') })) };
}

export async function saveImportanceTier(db: Db, actor: ActorContext | null, raw: ImportanceTierInput): Promise<ImportanceTierDTO> {
  requireActiveAdmin(actor);
  const parsed = importanceTierInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid importance tier');
  const input = parsed.data;
  return transaction(db, async (tx) => {
    // Serialize by table to cover creating a new code and updating an existing code together.
    await tx.$executeRaw`LOCK TABLE "ImportanceTier" IN SHARE ROW EXCLUSIVE MODE`;
    const current = input.id ? await tx.importanceTier.findUnique({ where: { id: input.id } }) : null;
    if (input.id && !current) throw new DomainError('NOT_FOUND', 'importance tier not found');
    if (current && current.code !== input.code) throw new DomainError('VALIDATION_FAILED', 'importance tier code is immutable');
    if (!current && await tx.importanceTier.findUnique({ where: { code: input.code } })) {
      throw new DomainError('VALIDATION_FAILED', 'importance tier code is already used');
    }
    const { id: _id, ...data } = input;
    void _id;
    const updated = current
      ? await tx.importanceTier.update({ where: { id: current.id }, data: { ...data, version: { increment: 1 } } })
      : await tx.importanceTier.create({ data });
    await writeAudit(tx, { actorId: actor.userId, action: 'importanceTier.saved', entity: 'ImportanceTier', entityId: updated.id,
      details: { code: updated.code, multiplierBps: updated.multiplierBps, enabled: updated.enabled, version: updated.version } });
    return tierDTO(updated);
  });
}

export async function updateEventSettings(db: Db, actor: ActorContext | null, raw: EventSettingsInput): Promise<EventSettingsDTO> {
  requireActiveAdmin(actor);
  const parsed = eventSettingsInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid event settings');
  if (parsed.data.maxBonusPoints > parsed.data.managerDailyBonusCap) {
    throw new DomainError('VALIDATION_FAILED', 'individual bonus exceeds the daily manager budget');
  }
  return transaction(db, async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "EventSettings" WHERE "id" = 'events' FOR UPDATE`;
    const settings = await tx.eventSettings.upsert({ where: { id: 'events' }, create: { id: 'events', ...parsed.data }, update: parsed.data });
    await writeAudit(tx, { actorId: actor.userId, action: 'eventSettings.updated', entity: 'EventSettings', entityId: 'events', details: parsed.data });
    return settingsDTO(settings);
  });
}

export async function grantEventManager(db: Db, actor: ActorContext | null, userId: string): Promise<void> {
  requireActiveAdmin(actor);
  await transaction(db, async (tx) => {
    await lockActiveUser(tx, userId);
    const exists = await tx.userRole.findFirst({ where: { userId, role: 'EVENT_MANAGER', branch: null } });
    if (exists) return;
    const role = await tx.userRole.create({ data: { userId, role: 'EVENT_MANAGER', branch: null } });
    await writeAudit(tx, { actorId: actor.userId, action: 'eventManager.granted', entity: 'UserRole', entityId: role.id, details: { userId } });
  });
}
