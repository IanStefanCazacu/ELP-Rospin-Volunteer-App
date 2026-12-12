# File ownership and lane interfaces (contract 2.0.0)

The event-extension wave in AGENT_EXECUTION_PLAN.md §12 supersedes the initial lane allocation:
O owns schema/contracts/API/actions/migrations; A owns events and volunteering services except
events/rewards.ts; B owns points/achievements and events/rewards.ts; C owns UI/catalogs/browser
tests. All test execution is centralized through O because Vitest recreates a shared test template.

All lanes share one working tree. Edit only files you own; request anything else from O.
Never run `npm install`, change `package.json`/lockfile, Prisma schema/migrations, or reset
another lane's files. A handoff lists: files changed, public interfaces, checks run **with
results**, limitations, integration risks.

| Owner | Files |
| --- | --- |
| **O** orchestrator | `package.json`, lockfile, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `prisma/**`, `scripts/**`, `docker-compose.yml`, `.env.example`, `src/contracts/**`, `src/server/db.ts`, `src/server/audit.ts`, `src/server/api.ts` (facade), `src/server/actions/**` (non-auth server actions), `test/db.ts`, `test/global-setup.ts`, `test/foundation.test.ts`, `README.md`, `docs/**` |
| **A** domain | `src/server/points/**`, `src/server/achievements/**` (incl. `__tests__`) |
| **B** identity/privacy | `src/server/auth/**`, `src/server/privacy/**`, `src/app/api/auth/**` (sign-in, callback, link, sign-out route handlers), `src/proxy.ts` if needed, their `__tests__` |
| **C** experience | `src/app/**` except `src/app/api/auth/**`, `src/components/**`, `src/i18n/**`, `messages/**`, `src/view-models/**`, `public/**`, `test/e2e/**` |

Installed for the lanes (ask O for anything else): next-intl 4.17.2, @playwright/test 1.66.0
(Chromium installed), openid-client 6.9.1, zod 4.6.7.

## Interfaces each lane provides

### A — `src/server/points/`, `src/server/achievements/`
- `ledger.ts`: `createLedger(db, ctx: { actorId: string | null; expectedRuleVersion?: number })`
  returning `{ awardPoints(userId, points, reason, source, sourceId, idempotencyKey): Promise<AwardResult> }`
  — the shared positional primitive (server-only).
- `reversal.ts`: `reverseAward(db, actor: ActorContext, originalId, reason): Promise<ReversalResult>`.
- `simulate.ts`: `simulateActivity(db, actor, input: SimulatedActivityInput): Promise<AwardResult>`
  (trusted adapter: derives points/reason/source/key from PointRule; replays reuse stored payload).
- `queries.ts`: `getDashboard(db, userId)`, `getHistory(db, userId, cursor?)`, `progressForUser(db, userId)`.
- `settings.ts`: `listRules`, `updatePointRule(db, actor, input)`, `listLevels`, `updateLevels(db, actor, input)`,
  `listSimulationTargets(db)`, `listRecentAwards(db)`.
All admin functions re-check `isGlobalAdmin(actor)` and `actor.onboardingStatus === 'ACTIVE'`.

### B — `src/server/auth/`, `src/server/privacy/`
- `auth/session.ts`: `getActor(): Promise<ActorContext | null>` (reads the session cookie, resolves
  roles/onboarding from the DB), `requireActor({ active = true } = {})` throwing
  `UNAUTHENTICATED` / `ONBOARDING_REQUIRED`, `getAccountStatus()`.
- `privacy/onboarding.ts`: `completeOwnOnboarding(db, actor, input)`.
- `privacy/visibility.ts`: `getOwnProfileSettings(db, actor)`, `setOwnProfileVisibility(db, actor, visible)`.
- `privacy/credentials.ts`: `getPrivateCredential(db, actor, id)`, `prepareLinkedInCredential(db, actor, id)`,
  `getPublicCredential(db, publicId)` (returns null for unknown **and** hidden).
- `auth/link.ts`: `beginAccountLink(actor, provider, safeReturnPath): Promise<string /* provider URL */>`.
- Route handlers under `src/app/api/auth/`: `signin/[provider]`, `callback/[provider]`, `signout`.

### C — UI
Pages listed in plan §9 (`/sign-in`, `/onboarding`, `/dashboard`, `/settings/accounts`,
`/settings/privacy`, `/admin`, `/credentials/[id]`, `/verify/[publicId]`). Reads call the facade
`src/server/api.ts`; mutations call `src/server/actions/*` (returns `ActionResult<T>`). Every
`DomainErrorCode` has RO and EN messages. Romanian is the default locale.
