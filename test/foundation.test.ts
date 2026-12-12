// G0 evidence: the runtime connection cannot mutate append-only records.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createTestDb, type TestDb } from './db.ts';

let db: TestDb;
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

const IMMUTABLE = ['PointTransaction', 'AuditLog', 'UserBadge', 'Credential', 'AwardMetadata', 'PointReversal'];

test('runtime role is not a superuser and does not own tables', async () => {
  const r = await db.runtimeQuery(`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
  expect(r.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
  const owned = await db.runtimeQuery(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public' AND tableowner = current_user`);
  expect(owned.rows[0].n).toBe(0);
});

test.each(IMMUTABLE)('runtime role cannot UPDATE, DELETE or TRUNCATE %s', async (table) => {
  await expect(db.runtimeQuery(`UPDATE "${table}" SET "${table === 'AwardMetadata' ? 'ruleVersion' : 'id'}" = "${table === 'AwardMetadata' ? 'ruleVersion' : 'id'}"`)).rejects.toThrow(/permission denied/);
  await expect(db.runtimeQuery(`DELETE FROM "${table}"`)).rejects.toThrow(/permission denied/);
  await expect(db.runtimeQuery(`TRUNCATE "${table}"`)).rejects.toThrow(/permission denied/);
});

test('even the owner is stopped by the append-only trigger', async () => {
  await db.ownerQuery(`INSERT INTO "User"(id, email, name) VALUES ('u1', 'u1@example.com', 'Test')`);
  await db.ownerQuery(`INSERT INTO "PointTransaction"(id, "userId", points, reason, source, "sourceId", "idempotencyKey")
    VALUES ('t1', 'u1', 10, 'event.checkin', 'events', '1', 'event:1:u1')`);
  await expect(db.ownerQuery(`UPDATE "PointTransaction" SET points = 1000`)).rejects.toThrow(/append-only/);
  await expect(db.ownerQuery(`DELETE FROM "PointTransaction"`)).rejects.toThrow(/append-only/);
});

test('database rejects a second positive award for the same activity and bad amounts', async () => {
  await db.ownerQuery(`INSERT INTO "User"(id, email, name) VALUES ('u2', 'u2@example.com', 'Test')`);
  await db.runtimeQuery(`INSERT INTO "PointTransaction"(id, "userId", points, reason, source, "sourceId", "idempotencyKey")
    VALUES ('a1', 'u2', 10, 'event.checkin', 'events', '42', 'event:42:u2')`);
  await expect(db.runtimeQuery(`INSERT INTO "PointTransaction"(id, "userId", points, reason, source, "sourceId", "idempotencyKey")
    VALUES ('a2', 'u2', 10, 'event.checkin', 'events', '42', 'other-key')`)).rejects.toThrow(/positive_activity_key/);
  await expect(db.runtimeQuery(`INSERT INTO "PointTransaction"(id, "userId", points, reason, source, "sourceId", "idempotencyKey")
    VALUES ('a3', 'u2', 0, 'x', 'events', '43', 'k3')`)).rejects.toThrow(/points_bounded/);
});
