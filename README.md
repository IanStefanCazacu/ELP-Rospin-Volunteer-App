# ROSPIN Platform – Modulul 6: Puncte, niveluri și LinkedIn

Points ledger, levels, badges and verifiable credentials for the ROSPIN Platform
(Code & Cookies 2026: theme 6). Every module (courses, games, events, volunteering) awards points
through one server-side function, `awardPoints`; points lead to levels and badges, and important
levels issue a credential with a public verification page and LinkedIn "Add to profile" fields.

> Test data only. Every seeded person is fictional (`@example.com`). Do not load real personal data.

## Commands to run, step by step

Same commands on Windows (PowerShell), macOS and Linux. Run them in the project folder. Needs Node 22+
and PostgreSQL 14+ (or Docker) installed, see below.

**First time on a computer:**
```bash
git clone https://github.com/IanStefanCazacu/ELP-Rospin-Volunteer-App.git
cd ELP-Rospin-Volunteer-App
npm run demo                      # then open http://localhost:3000
```

**Every day, and after `git pull origin main`:**
```bash
npm run demo
```
Stop the app with **Ctrl+C**.

`npm run demo` = `npm run setup`, then the app. Setup does everything that is needed, and only what
is needed: installs the packages (when missing or `package-lock.json` changed), creates `.env`,
starts the database, applies new migrations, and fills a **brand-new** database with the team's
shared test accounts, events and sign-in codes (`prisma/demo-data`). A database that already has
accounts is never replaced. To take newer shared data later (this **replaces** your local data):
`npm run db:import -- --replace`.

**Sharing your test data with the team:**
```bash
npm run db:export                 # fictional accounts only; real accounts are left out
git add prisma/demo-data/data.json
git commit -m "Update shared test data"
git push
```

**Sign in:** `http://localhost:3000/sign-in` → "Sign-in code", with a volunteer's code (from the
manager who created the account, or `npm run volunteers:demo` for new fictional ones). Google and
LinkedIn need OAuth apps (see **OAuth setup**).

If the page does not load, see **"Connection reset"** below.

## Quick start (one command)

Requirements: **Node 22+** (tested on 22.23.3, see `.nvmrc`; Node 24 also works), and either
**PostgreSQL 14+** or **Docker**. Works on **Windows** (PowerShell or cmd), macOS and Linux: every
script is TypeScript run by Node, with no bash. Setup finds an installed PostgreSQL even when it is not
on `PATH` (Windows: `C:\Program Files\PostgreSQL\<version>\bin`; set `PG_BIN` for other folders),
and creates a private database for this project in `./.pgdata` on port 54329.

```bash
npm run demo        # installs packages, creates .env, starts Postgres, migrates, adds test data, starts Next.js
```

Open http://localhost:3000. `npm run demo` is safe to re-run: the seed never overwrites existing rows.

Volunteers sign in with a personal code; Google and LinkedIn sign-in need OAuth apps (see **OAuth
setup** below). Without them those two buttons show "provider not configured"; code sign-in, the
public verification page and all automated tests still work.

| Command | What it does |
| --- | --- |
| `npm run setup` | Packages (`npm ci`, only when missing or `package-lock.json` changed) → `.env` (if missing) → `PERSONAL_DATA_KEY` (if missing) → PostgreSQL (one already reachable at `DATABASE_ADMIN_URL`, else docker compose, else a local cluster in `./.pgdata`) → roles → migrations → seed; a brand-new database gets the shared test data (`prisma/demo-data`) instead |
| `npm run demo` | `setup`, then `next dev`. The one command to use every day |
| `npm run dev` | The Next.js dev server on http://localhost:3000 (database already set up; starts it if stopped, warns if port 3000 is taken) |
| `npm run db:local` | Only starts the project's local PostgreSQL (`./.pgdata`, port 54329); the commands above do this themselves. Stop it with `npx tsx scripts/pg-local.ts stop` |
| `npm run db:migrate` | Applies new migrations and refreshes the runtime role's permissions. **Run it after every `git pull`** that adds a folder in `prisma/migrations/` |
| `npm run db:seed` | Adds the fictional seed data (never overwrites existing rows) |
| `npm run db:export` | Writes this database's **test data** to `prisma/demo-data/data.json` (commit it): every fictional account with its events, points, badges, sign-in codes and encrypted identity data. Real accounts (Google/LinkedIn sign-in or a non-test e-mail), their data, sessions and sign-in links are left out; the export fails if any would remain |
| `npm run db:import -- --replace` | **Replaces** this machine's database with `prisma/demo-data/data.json`, so another computer has the same accounts, events and working sign-in codes. Sets `.env` to the demo `PERSONAL_DATA_KEY` if needed |
| `npm test` | Unit + PostgreSQL integration tests (Vitest; isolated database per test file) |
| `npx vitest run <path>` | Only some unit/integration tests, e.g. `npx vitest run src/server/personal-data` |
| `npm run test:e2e` | Browser tests (Playwright): recreates an isolated `rospin_e2e` database, seeds it, builds into `.next-e2e` and serves on port 3200 — never touches the demo database |
| `npm run test:e2e -- --project=chromium <file>` | Only some browser tests, e.g. `npm run test:e2e -- --project=chromium profile` (desktop only, one file) |
| `npm run test:mobile` | The phone-layout browser tests only: iPhone SE, iPhone 13 and Pixel 7 screen sizes (Chromium emulation) |
| `npx playwright install chromium` | One-time download of the browser used by the browser tests |
| `npm run typecheck` | TypeScript |
| `npm run admin:grant -- --email <address>` | Grants global ADMIN to one existing account (see **Admin access**) |
| `npm run volunteers:demo [-- <count>]` | Creates fictional volunteer accounts (default 5) on this machine's database and prints their **sign-in codes**. Codes exist only in the database they were made in (or copied with `db:export`/`db:import`) |

`npm run dev`, `npm run setup`, `db:import` and `db:export` start the project's database themselves
when it is not running (e.g. after a restart); `npm run db:local` does only that.

After pulling changes from teammates: `npm run demo` (or `npm run setup`) installs, migrates and
adds whatever is missing.

### On another computer, and from other devices on the same network

- **Another computer (fresh clone):** install Node 22+ and PostgreSQL 14+ (or Docker), then
  `npm run demo`: the new database gets the same test accounts, events and sign-in codes as the
  team's shared copy. Refresh the shared copy with
  `npm run db:export` and commit `prisma/demo-data/data.json`. `npm run setup` creates that
  computer's own `.env` (new `AUTH_SECRET`; the demo `PERSONAL_DATA_KEY` from `.env.example`),
  database and fictional seed. Nothing in the repository is tied to one computer. Google/LinkedIn sign-in needs the OAuth client ids/secrets in that `.env` (never commit
  them; copy them privately or create your own apps, see **OAuth setup**).
- **Phones and other computers on the same Wi-Fi/LAN:** open `http://<this computer's address>:3000`
  (for example `http://192.168.1.20:3000`; on Linux `hostname -I`, on macOS `ipconfig getifaddr en0`,
  on Windows `ipconfig`, "IPv4 Address"). On Windows, allow Node.js through the firewall when asked. The dev server allows this computer's own network addresses and name
  automatically (`next.config.ts`; add others with `DEV_ALLOWED_HOSTS`), so pages, buttons and
  sign-in with a code work there. The firewall must allow port 3000.
- **What does not work from other devices:** Google and LinkedIn sign-in. They return the person to
  `APP_ORIGIN` (`http://localhost:3000`), and Google/LinkedIn only accept `localhost` or a public
  `https` address as return addresses, never a home-network address. On other devices, sign in with a
  personal code (volunteers), or host the app on a public `https` address (see **Known limitations**).

**"Connection reset" / page never loads:** another program holds port 3000; `npm run dev` warns about
this. Find it: Windows `netstat -ano | findstr :3000`, then
`Get-CimInstance Win32_Process -Filter "ProcessId=<number>"`; macOS/Linux `lsof -i :3000`.
- An older `npm run dev` still running: stop it (`Stop-Process -Id <number>` / `kill <PID>`).
- `postgres.exe`: a PostgreSQL installed with port 3000. Set `port = 5432` in its `postgresql.conf`
  (Windows: `C:\Program Files\PostgreSQL\<version>\data`) and restart its service
  (`Restart-Service postgresql-x64-<version>`). This app uses its own database on port 54329.
- Running the app on another port (`npm run dev -- -p 3001`) works for code sign-in, but Google and
  LinkedIn always return to `APP_ORIGIN` (`http://localhost:3000`).

## Environment (`.env.example`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Runtime connection, **restricted** role `rospin_app`: cannot UPDATE/DELETE ledger, audit or issuance rows |
| `MIGRATION_DATABASE_URL` | Table-owner role `rospin_owner`, used only by migrations, seed and admin provisioning |
| `DATABASE_ADMIN_URL` | Local superuser used once by `scripts/db-bootstrap.ts` to create the two roles and the database |
| `APP_ORIGIN` | Exact origin the app runs on (OAuth redirect URIs and verification links are built from it) |
| `AUTH_SECRET` | ≥ 32 random bytes; signs short-lived OAuth state cookies (generated by `npm run setup`) |
| `BUSINESS_TIMEZONE` | `Europe/Bucharest` (daily caps, ages, issue dates) |
| `DEV_ALLOWED_HOSTS` | Optional, `npm run dev` only: extra host names other devices may use to open the dev server (this computer's own addresses are allowed automatically) |
| `PERSONAL_DATA_KEY` | 64 hex characters; encrypts volunteers' CNP, ID card, address and IBAN. `.env.example` ships a **public demo key** so every machine can read the fictional data in `prisma/demo-data` — test data only: the app refuses it on a public https `APP_ORIGIN`. For real data set a new random key before storing any, keep it private, back it up with the database and never change it (data encrypted with a lost key cannot be recovered) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google web OAuth client |
| `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | LinkedIn app with "Sign In with LinkedIn using OpenID Connect" |
| `LINKEDIN_ORGANIZATION_ID` | Optional numeric LinkedIn organization id for the Add-to-profile link |

`.env` is git-ignored. Never commit real secrets.

## OAuth setup

Follow **[docs/OAUTH_SETUP.md](docs/OAUTH_SETUP.md)**. In short: create a Google web client and a
LinkedIn app (OpenID Connect product), register the redirect URIs
`http://localhost:3000/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/linkedin`,
put the client ids/secrets into `.env`, restart. Only `openid profile email` is requested.

Account rules (decided by the project owner, they override the brief's "Intră ca..." switcher):

- Sign in with **Google or LinkedIn**. Identities are keyed by provider subject, never merged by email.
- New accounts start **private** and must enter a birth date: 16+ → active; under 16 → blocked until
  a guardian-consent process exists (out of scope for this MVP).
- Google users must **connect LinkedIn** (Settings → Accounts) before "Add to profile" is offered;
  LinkedIn sign-in counts as connected.

## Admin access

There is no way to become ADMIN from the UI or from provider data. Sign in once, then:

```bash
npm run admin:grant -- --email you@your-provider-account.example
```

The seed also contains a fictional admin (`admin@example.com`), usable only in automated tests.

## Test users (fictional seed)

| Key | Name | Role | Notes |
| --- | --- | --- | --- |
| admin | Ada Admin (fictiv) | ADMIN | global admin |
| participant | Ana Participant (fictiv) | PARTICIPANT | public profile, 100 points, level 2 credential |
| voluntar | Victor Voluntar (fictiv) | VOLUNTAR | public profile, 50 points |
| minor17 | Mara Minoră 17 (fictiv) | PARTICIPANT | 17 years old, active, **hidden by default** |
| minor15 | Matei Minor 15 (fictiv) | PARTICIPANT | 15 years old, **blocked pending guardian consent** |
| … | one user per remaining role | COORDONATOR_FILIALA, RESPONSABIL_VOLUNTARI, FINANCIAR, EDITOR_CURS, EDITOR_STIRI, STAFF_EVENIMENT | |

Seed scoring: event check-in 40, course completed 30, game result 30, volunteering shift 50.
Levels 1/2/3 at 0/100/250 points; a credential is issued at level 2. Badges: "first event" and
"three different courses". All editable in `/admin`.

## Acceptance test (brief, "Cum testăm")

Automated: `npm test` runs all four criteria against PostgreSQL
(`src/server/points/__tests__/ledger.integration.test.ts`, `src/server/privacy/__tests__/privacy.integration.test.ts`),
and `npm run test:e2e` walks them in a browser (`test/e2e/acceptance.spec.ts`, `test/e2e/public.spec.ts`)
using test-only sessions for the fictional seed users.

By hand (after OAuth setup and `npm run admin:grant` for your account):

1. **Three activities → next level.** Sign in, complete onboarding (adult birth date). In `/admin` →
   simulator choose yourself, rule *event check-in* with activity `demo-1`, then *course completed*
   `demo-2`, then *game result* `demo-3`. Your dashboard shows 100 points, level 2, and a new credential.
2. **Same idempotency key twice → points once.** Submit *event check-in* `demo-1` again. The
   simulator reports "already recorded" (replayed); the balance stays 100.
3. **Verification page shows name, level, date, ROSPIN, no email.** Open the credential from the
   dashboard → "Verification page". It shows your name, level 2, the issue date and ROSPIN; no email.
4. **Hide profile; minors hidden by default.** Profile → Privacy → turn the public profile off and
   reload the verification URL: it now shows the generic "unavailable" page. The fictional minors are
   private by default (automated test `privacy.integration.test.ts`).

## Five-minute demo

1. (0:30) Problem and model: one append-only ledger, balance = SUM, no editable balance field.
2. (1:30) Sign in with Google → onboarding → dashboard at 0 points. Admin simulator: three activities
   → level 2, badge "first event", credential issued.
3. (0:45) Replay the same activity: "already recorded", balance unchanged. Reverse one award as admin
   with a reason: level drops to 1, the credential and badge remain (history shows the correction).
4. (1:15) Credential page → "Connect LinkedIn" (Google user) → after linking: copy fields + "Add to
   profile". Open the public verification page in a private window.
5. (0:30) Profile → hide profile → the same verification URL becomes "unavailable".
6. (0:30) `npm test`: concurrency, daily caps, injected audit failure, permissions.

## Architecture

- **Stack:** TypeScript, Next.js 16 (App Router), PostgreSQL, Prisma 7 (`@prisma/adapter-pg`), Zod,
  openid-client, next-intl (Romanian default, English).
- **Common model** (brief) unchanged: `Branch`, `User`, `UserRole`, `AuditLog`, `PointTransaction`.
  Module tables: `PointRule`, `Level`, `Badge`, `UserBadge`, `Credential`, `ProfileSettings`,
  `AwardMetadata`, `PointReversal`, plus `Identity`, `Session`, `AccountLinkIntent`.
- **`awardPoints(userId, points, reason, source, sourceId, idempotencyKey)`** —
  `src/server/points/ledger.ts`, server-only (never a route or server action). Keys follow
  `<source>:<id>:<user>` (`event:42:user_7`; sources `events`, `courses`, `games`, `volunteering`).
  Inside one transaction: lock the user row → replay/conflict check → one award per real activity →
  lock and check the rule → daily cap (Europe/Bucharest day) → insert ledger row, metadata, audit →
  issue badges/credentials. Any failure rolls everything back.
- **Append-only** `PointTransaction`, `AuditLog`, `UserBadge`, `Credential`, `AwardMetadata`,
  `PointReversal`: database triggers plus runtime-role grants (the app connects as a role that cannot
  UPDATE/DELETE them). Mistakes are fixed by an ADMIN full reversal (a negative row).
- **Audit (brief):** every important action is written to `AuditLog` **in the same transaction** as the
  action (`writeAudit` in `src/server/audit.ts`), so either both are saved or neither. This covers
  points awarded and reversed, approved/rejected worked time and event completion, every badge award
  (automatic: `achievement.awarded`, by an admin or manager: `achievement.granted`, revoked:
  `achievement.revoked`), credentials issued, badge public links created, rule/level/tier/settings
  edits (including deleted levels), sign-in, account linking, visibility, and volunteers' identity
  data (created, viewed, updated). Audit rows never contain personal values (no email, birth date,
  CNP, IBAN, address or free-text messages); the runtime role cannot change or delete them.
- **Volunteers' identity and payment details:** when an event manager creates an account, the CNP,
  ID card series and number, home address and IBAN are required (`VolunteerPersonalData`). They are
  checked (CNP check digit and birth date, IBAN mod-97, ID card format), encrypted per field with
  AES-256-GCM (`PERSONAL_DATA_KEY`, `src/server/personal-data/crypto.ts`), and a database rule
  refuses unencrypted values; one CNP cannot belong to two accounts. Afterwards only global admins can
  see them: **Administrator → Volunteers' identity and payment details** lists masked values, and
  opening one person's full details or saving changes is audited. Managers do not see them again.
- **Privacy:** public verification shows only title, display name, issued level, issue date, issuer
  and public ID (128-bit random). Hidden, unknown and minor-default credentials all return the same
  "unavailable" page; visibility is checked on every request (no caching).
- Code map: `src/contracts` (DTOs, errors), `src/server/points` + `achievements` (domain),
  `src/server/auth` + `privacy` (identity, sessions, onboarding, credential access), `src/server/api.ts`
  (facade for pages), `src/server/actions` (server actions), `src/app` (pages), `messages/` (RO/EN).
  More in `docs/AGENT_EXECUTION_PLAN.md` and `docs/OWNERSHIP.md`.

## Libraries and licenses

Direct dependencies (all compatible with MIT):

| Package | License |
| --- | --- |
| next, react, react-dom | MIT |
| @prisma/client, @prisma/adapter-pg, prisma | Apache-2.0 |
| pg | MIT |
| zod | MIT |
| openid-client | MIT |
| next-intl | MIT |
| server-only | MIT |
| typescript | Apache-2.0 |
| vitest, tsx | MIT |
| @playwright/test | Apache-2.0 |
| @types/node, @types/react, @types/react-dom, @types/pg | MIT |

A full transitive license report was not generated for this handover (see Known limitations).

## Event managers and volunteer hours

Admins can grant the dedicated **EVENT_MANAGER** role from **Admin → Event settings** (`/admin/events`).
Managers use **Events** (`/events`) to create scheduled events and assign active members as volunteers.
There is no limit on how many events a manager runs, including at the same time. Managers can add
existing accounts from a search, or create a new account (name, email, phone, branch, birth date, and
the identity and payment details described under **Architecture**) and give the person a sign-in code.

For each assignment, the manager selects an admin-configured importance tier. Volunteers submit
completed work intervals, and the event manager approves or rejects them. Points are awarded only
on approval. Submitted work cannot be in the future, outside the event, overlap another entry,
or exceed **16 elapsed hours per volunteer per calendar day across all events**, including pending
and approved entries. Each entry is also limited to 16 elapsed hours. Daily boundaries use
`Europe/Bucharest`; datetime inputs use the browser's local timezone and are converted to UTC.
Rejected entries release their time reservation; reversing awarded points does not release approved
hours. A completed event allows review of previously submitted work; new submissions must be made
before it is marked completed. Cancelled events cannot earn new approvals or bonuses.

Default admin-editable scoring and reward bounds:

| Setting | Initial value |
| --- | --- |
| Base points per hour | 60 (configurable 1–60) |
| Importance tiers | Standard ×1, Important ×1.5, Critical ×2 (up to ×3) |
| Maximum one-off manager bonus | 200 points |
| Manager daily bonus budget, across all owned events | 1,000 points |
| Maximum temporary multiplier | ×3 for at most 24 hours |

Managers can grant a one-off bonus or schedule a prospective multiplier for volunteers assigned to
their own events. A reason is mandatory, self-awards are forbidden, and overlapping timed boosts
on one assignment are rejected. Bonuses on completed events are supported. Temporary boosts apply
only inside their event and only to work falling in the boost window; scheduling one does not award
points immediately. A boost multiplies the importance-weighted hourly rate, never the existing balance.

Hourly calculation: `duration × base rate × importance × applicable timed boost`. The server splits
work at boost boundaries, calculates using integer arithmetic, and rounds down once per submitted
entry. The rate, importance, boost segments, and computed amount are snapshotted at submission;
later configuration edits cannot change submitted or approved earnings. Approval, points,
achievements, and audit commit together. Bonus retries never pay twice or consume allowance twice.
The legacy fixed volunteering-shift rule is retained solely in the ADMIN activity simulator;
the actual time-approval workflow issues only its hourly award, with no automatic fixed shift bonus.

Progression now has **100 levels**. The first transition costs 100 points and each following
transition costs 25 more: level thresholds begin 0, 100, 225, 375, 550; level 100 requires 131,175
total points. Admin edits must preserve all 100 levels with strictly increasing transition costs.
Credential milestones are initially levels 2, 5, 10, 20, 50 and 100. Existing issued credential
snapshots stay unchanged when thresholds or point balances change.

The migration installs default tiers/settings and the 100-level progression without modifying
historical ledger rows or issued credentials. Re-running the seed preserves admin-edited settings
and existing accounts. The fictional `manager@example.com` seed account is only a fixture, not a
public login credential; real users sign in with Google/LinkedIn and receive manager access from an admin.

## Known limitations

- **Live OAuth not yet verified**: no Google/LinkedIn apps existed during the hackathon. The flows are
  tested against a local fake OIDC issuer; live sign-in must be checked after setup (docs/OAUTH_SETUP.md).
- Verification links point to `APP_ORIGIN` (localhost); they are not usable by employers until the
  platform is hosted.
- Under-16 accounts stay blocked: the guardian-consent workflow is out of scope.
- No account unlinking/merging, Open Badges export or credential revocation UI
  (`Credential.revokedAt` is reserved).
- Volunteers' identity data has no deletion/retention workflow yet (GDPR erasure requests must be
  handled by the database owner), and changing `PERSONAL_DATA_KEY` has no re-encryption tool.
- Expired sessions are removed when next used (no cleanup job).
- The "unavailable" verification page (404) is rendered by Next.js 16.5.1 on the client, so browsers
  without JavaScript see an empty page body. Status code and privacy are unaffected.
- The onboarding form for a brand-new (pending) account is not covered by browser tests; it needs a
  live OAuth sign-in. Its server rules are covered by integration tests (ages 15/16/17/18, invalid dates).
- An unconfigured provider is reported to the UI as a generic temporary failure when linking.
- Full transitive dependency license report not generated.

## License

MIT — see [LICENSE](LICENSE).
