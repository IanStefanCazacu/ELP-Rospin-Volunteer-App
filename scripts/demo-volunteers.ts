// Creates fictional volunteer accounts (with sign-in codes) on THIS machine's database, through the
// app's own service: same validation, encryption and audit as a manager adding them in Events.
// Fictional data only ("(fictiv)", @example.com, generated CNP/IBAN). Needs the seed (npm run setup).
// Usage: npm run volunteers:demo [-- <how many, 1–20, default 5>]
import './env.ts'; // loads .env first (database URL, PERSONAL_DATA_KEY)
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/server/db.ts';
import { createVolunteerAccount } from '../src/server/volunteers/service.ts';
import { DomainError, type ActorContext } from '../src/contracts/index.ts';
import { fakeCnp } from '../test/personal-data.ts';

const PEOPLE = [
  ['Ana Ionescu', 'BUCURESTI', '2000-03-14', true, 'RX', 'Str. Lalelelor nr. 12, București, sector 3'],
  ['Mihai Popa', 'CLUJ_NAPOCA', '1997-11-02', false, 'CJ', 'Str. Observatorului nr. 45, Cluj-Napoca, jud. Cluj'],
  ['Elena Dumitru', 'TIMISOARA', '2002-07-25', true, 'TM', 'Bd. Revoluției nr. 8, Timișoara, jud. Timiș'],
  ['Andrei Stan', 'PITESTI', '1999-01-30', false, 'AG', 'Str. Exercițiu nr. 3, Pitești, jud. Argeș'],
  ['Ioana Marin', 'BUZAU', '2004-09-09', true, 'XZ', 'Str. Unirii nr. 21, Buzău, jud. Buzău'],
  ['Radu Georgescu', 'CLUJ_NAPOCA', '1996-05-19', false, 'CJ', 'Str. Republicii nr. 7, Cluj-Napoca, jud. Cluj'],
  ['Maria Constantin', 'BUCURESTI', '2001-12-03', true, 'RD', 'Calea Victoriei nr. 100, București, sector 1'],
  ['Vlad Munteanu', 'TIMISOARA', '1998-08-27', false, 'TM', 'Str. Gheorghe Lazăr nr. 15, Timișoara, jud. Timiș'],
  ['Cristina Rusu', 'PITESTI', '2003-02-11', true, 'AS', 'Bd. Republicii nr. 40, Pitești, jud. Argeș'],
  ['Bogdan Matei', 'BUZAU', '1995-10-06', false, 'XZ', 'Str. Bistriței nr. 9, Buzău, jud. Buzău'],
] as const;

/** A fictional Romanian IBAN with correct check digits (bank code "TEST"). */
function fakeIban(account: string): string {
  const bban = `TEST${account.padStart(16, '0').slice(-16)}`;
  const digits = `${bban}RO00`.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return `RO${String(98 - rest).padStart(2, '0')}${bban}`;
}

export async function createDemoVolunteers(count: number) {
  const manager = await prisma.userRole.findFirst({ where: { role: 'EVENT_MANAGER' }, select: { userId: true } });
  if (!manager) throw new Error('No event manager in the database: run `npm run setup` first (it adds the fictional seed).');
  const actor: ActorContext = { userId: manager.userId, sessionId: 'demo-volunteers-script', roles: [{ role: 'EVENT_MANAGER', branch: null }], onboardingStatus: 'ACTIVE' };
  const stamp = Date.now().toString().slice(-7);
  const created: Array<{ name: string; branch: string; code: string }> = [];
  for (let i = 0; i < count; i++) {
    const [name, branch, birthDate, female, series, address] = PEOPLE[i % PEOPLE.length];
    const slug = name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, '.');
    for (let attempt = 0; ; attempt++) {
      try {
        const v = await createVolunteerAccount(prisma, actor, {
          name: `${name} (fictiv)`, email: `${slug}.${stamp}${i}@example.com`, phone: `+40 700 000 ${String(100 + i).slice(-3)}`,
          branch, birthDate, cnp: fakeCnp(birthDate, Math.floor(Math.random() * 1000), female),
          idCard: `${series} ${String(100000 + Math.floor(Math.random() * 900000))}`, address, iban: fakeIban(`${stamp}${i}${attempt}`),
        });
        created.push({ name: v.name, branch, code: v.code });
        break;
      } catch (e) {
        // A random CNP serial can repeat one made earlier: try another.
        if (e instanceof DomainError && e.code === 'PERSONAL_ID_IN_USE' && attempt < 10) continue;
        throw e;
      }
    }
  }
  return created;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = Number(process.argv[2] ?? 5);
  if (!Number.isInteger(count) || count < 1 || count > 20) { console.error('Give a number from 1 to 20.'); process.exit(2); }
  try {
    const rows = await createDemoVolunteers(count);
    console.log('\nFictional volunteer accounts created on this machine (sign in at /sign-in → "Sign-in code"):\n');
    for (const r of rows) console.log(`  ${r.code}   ${r.name}  (${r.branch})`);
    console.log('\nThe codes work only with this machine\'s database. Details are editable in Administrator → identity data.\n');
  } finally { await prisma.$disconnect(); }
}
