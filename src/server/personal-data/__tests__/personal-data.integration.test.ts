// Identity/payment details of manager-created accounts, as the restricted runtime role.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext } from '../../../contracts/index.ts';
import { admin, createUser, seedReference } from '../../points/__tests__/fixtures.ts';
import { createVolunteerAccount } from '../../volunteers/service.ts';
import { getPersonalDataAdmin, listPersonalDataAdmin, savePersonalDataAdmin } from '../service.ts';
import { fakeCnp, fakePersonalData, FAKE_IBAN } from '../../../../test/personal-data.ts';

let db: TestDb; let mgr: ActorContext; let adm: ActorContext; let n = 100;
beforeAll(async () => {
  db = await createTestDb(); await seedReference(db); adm = await admin(db);
  mgr = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
});
afterAll(async () => { await db?.drop(); });

const NOW = new Date('2026-12-12T10:00:00Z');
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { return e instanceof DomainError ? e.code : String(e); }
}
async function newVolunteer(birthDate = '1998-03-09') {
  const k = ++n;
  const personal = fakePersonalData(birthDate, k);
  const v = await createVolunteerAccount(db.prisma, mgr, {
    name: `Voluntar Test ${k}`, email: `pd${k}@example.com`, phone: '+40 712 000 000', branch: 'CLUJ_NAPOCA', birthDate, ...personal,
  }, NOW);
  return { ...v, personal };
}
const audits = async (userId: string) => (await db.ownerQuery(
  `SELECT action, "actorId", details FROM "AuditLog" WHERE entity = 'VolunteerPersonalData' AND "entityId" = $1 ORDER BY "createdAt", id`, [userId],
)).rows as Array<{ action: string; actorId: string | null; details: unknown }>;

describe('volunteer personal data', () => {
  test('required when a manager creates an account; stored encrypted only; audit names fields, never values', async () => {
    const v = await newVolunteer();
    const [row] = (await db.ownerQuery(`SELECT * FROM "VolunteerPersonalData" WHERE "userId" = $1`, [v.userId])).rows as Array<Record<string, string>>;
    const raw = JSON.stringify(row);
    for (const plain of [v.personal.cnp, 'CJ123456', 'Exemplului', FAKE_IBAN]) expect(raw).not.toContain(plain);
    expect(row.createdById).toBe(mgr.userId);
    expect(await audits(v.userId)).toEqual([{ action: 'personalData.created', actorId: mgr.userId, details: { fields: ['cnp', 'idCard', 'address', 'iban'] } }]);
    const everyAudit = JSON.stringify((await db.ownerQuery(`SELECT details FROM "AuditLog"`)).rows);
    expect(everyAudit).not.toContain(v.personal.cnp); expect(everyAudit).not.toContain(FAKE_IBAN);

    // Missing or invalid details, a CNP that does not match the birth date, a CNP already used.
    const base = { name: 'X Test', phone: '+40 712 000 000', branch: 'CLUJ_NAPOCA' as const, birthDate: '1998-03-09' };
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, { ...base, email: 'pd-miss@example.com' } as never, NOW))).toBe('VALIDATION_FAILED');
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, { ...base, email: 'pd-bad@example.com', ...fakePersonalData('1998-03-09', 1), iban: 'RO49AAAA1B31007593840001' }, NOW))).toBe('VALIDATION_FAILED');
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, { ...base, email: 'pd-date@example.com', ...fakePersonalData('1998-03-10', 2) }, NOW))).toBe('CNP_BIRTH_DATE_MISMATCH');
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, { ...base, email: 'pd-dup@example.com', ...v.personal }, NOW))).toBe('PERSONAL_ID_IN_USE');
    expect((await db.ownerQuery(`SELECT 1 FROM "User" WHERE email LIKE 'pd-%@example.com'`)).rowCount).toBe(0); // nothing half-created
  });

  test('only global admins list (masked), open (audited) and edit (audited, changed fields only)', async () => {
    const v = await newVolunteer('2001-11-30');
    const legacy = await newVolunteer();
    await db.ownerQuery(`DELETE FROM "VolunteerPersonalData" WHERE "userId" = $1`, [legacy.userId]); // account from before this feature

    for (const who of [mgr, await createUser(db)]) {
      expect(await codeOf(listPersonalDataAdmin(db.prisma, who))).toBe('FORBIDDEN');
      expect(await codeOf(getPersonalDataAdmin(db.prisma, who, v.userId))).toBe('FORBIDDEN');
      expect(await codeOf(savePersonalDataAdmin(db.prisma, who, { userId: v.userId, ...v.personal }))).toBe('FORBIDDEN');
    }
    const list = await listPersonalDataAdmin(db.prisma, adm);
    const mine = list.find((r) => r.userId === v.userId)!;
    expect(mine).toMatchObject({ complete: true, cnpMasked: `•••••••••${v.personal.cnp.slice(-4)}`, idCardMasked: 'CJ ••••56', ibanMasked: 'RO49 •••• •••• 0000' });
    expect(JSON.stringify(list)).not.toContain(v.personal.cnp);
    expect(list.find((r) => r.userId === legacy.userId)).toMatchObject({ complete: false, cnpMasked: null });

    expect(await getPersonalDataAdmin(db.prisma, adm, v.userId)).toMatchObject({ cnp: v.personal.cnp, idCard: 'CJ123456', iban: FAKE_IBAN });
    expect(await getPersonalDataAdmin(db.prisma, adm, legacy.userId)).toBeNull();
    const plainUser = await createUser(db);
    expect(await codeOf(getPersonalDataAdmin(db.prisma, adm, plainUser.userId))).toBe('NOT_FOUND');
    expect(await codeOf(savePersonalDataAdmin(db.prisma, adm, { userId: plainUser.userId, ...v.personal }))).toBe('NOT_FOUND');

    const saved = await savePersonalDataAdmin(db.prisma, adm, { userId: v.userId, ...v.personal, address: 'Bd. Nou nr. 2, Timișoara, jud. Timiș' });
    expect(saved.complete).toBe(true);
    await savePersonalDataAdmin(db.prisma, adm, { userId: v.userId, ...v.personal, address: 'Bd. Nou nr. 2, Timișoara, jud. Timiș' }); // no change, no audit
    expect(await codeOf(savePersonalDataAdmin(db.prisma, adm, { userId: v.userId, ...v.personal, cnp: fakeCnp('2001-12-01', 9) }))).toBe('CNP_BIRTH_DATE_MISMATCH');
    expect((await audits(v.userId)).map((a) => [a.action, a.details])).toEqual([
      ['personalData.created', { fields: ['cnp', 'idCard', 'address', 'iban'] }],
      ['personalData.viewed', {}],
      ['personalData.updated', { fields: ['address'] }],
    ]);

    // Filling in an account created before this feature.
    await savePersonalDataAdmin(db.prisma, adm, { userId: legacy.userId, ...legacy.personal });
    expect((await audits(legacy.userId)).at(-1)).toMatchObject({ action: 'personalData.created', actorId: adm.userId });
    // Another person's CNP cannot be reused by an admin edit either.
    const sameBirthday = await newVolunteer('2001-11-30');
    expect(await codeOf(savePersonalDataAdmin(db.prisma, adm, { userId: sameBirthday.userId, ...sameBirthday.personal, cnp: v.personal.cnp }))).toBe('PERSONAL_ID_IN_USE');
  });

  test('the runtime role cannot delete details or store plain text', async () => {
    const v = await newVolunteer('1995-07-04');
    await expect(db.prisma.$executeRaw`DELETE FROM "VolunteerPersonalData" WHERE "userId" = ${v.userId}`).rejects.toThrow();
    await expect(db.prisma.$executeRaw`UPDATE "VolunteerPersonalData" SET "cnp" = ${v.personal.cnp} WHERE "userId" = ${v.userId}`).rejects.toThrow();
  });
});
