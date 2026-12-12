# ROSPIN Module 6 — agent execution plan

Status: the baseline and event-management extension are implemented in the workspace; automated integration and browser verification passed. Live Google/LinkedIn sign-in is a separate provider-dependent gate.

Repository: https://github.com/IanStefanCazacu/ELP-Rospin-Volunteer-App

Previous repository: https://github.com/torjex/code-cokkies-rospin6 (retained locally as remote `torjex`; `origin` points to the new repository).

Workspace: `/home/app/Documents/code cokkies hack`

## 1. Objective and authoritative decisions

Deliver the points, levels, badges, and verifiable-credentials module described in the [ROSPIN brief](https://docs.google.com/document/d/1TnuBF8rhhmdxWGVR3NhoWeAJS5CI3syS/edit). Keep the shared model and implement one complete vertical flow, with documented integration boundaries for other modules.

The user’s decisions override conflicting brief instructions:

- Two humans are available for roughly 30 hours. Agents do the implementation; humans supply provider configuration, resolve product questions, and review the result. Do not equate this with 30 hours of sequential agent execution or silently assume 60 person-hours.
- Authentication is real Google or LinkedIn OAuth/OIDC. The brief’s public demo-user switcher is superseded.
- Google users must connect LinkedIn before the Add to profile action becomes available. LinkedIn sign-in establishes that connection immediately. Existing connected users skip linking regardless of which provider they used for the current session.
- A point reversal changes current points and possibly current level. Earned badges and credentials remain earned, with issuance facts preserved.
- Hiding a profile also hides identifying information on public credential-verification pages. Minors start hidden.
- Use editable demo scoring and a restrained ROSPIN space theme. Romanian is the default language; English is supported.
- Only synthetic activity data and fictional seed profiles belong in the repository. Real OAuth tester identities stay in the local database and must never appear in committed seeds, screenshots, logs, or database exports.
- No deployment or publication is part of this plan. The local checkout now tracks the new repository; live provider configuration and sign-in still require verification rather than inference from the code.

“Add to LinkedIn” means sharing an earned credential, not synchronizing the numeric points balance. The linked-account prerequisite is a product requirement; it does not grant profile-write capabilities. LinkedIn documents a user-completed form with manual credential entry, so implement copy fields plus Add to profile, without promising autofill or automatic updates. [LinkedIn Add to Profile](https://www.linkedin.com/help/learning/answer/a528030)

## 2. Orchestration and ownership

Maximum active implementation team: orchestrator plus three workers. The planning reviewers are not implementation workers until explicitly reassigned.

| Role | Exclusive responsibility | Output |
| --- | --- | --- |
| O — orchestrator | Repository setup, package manifest/lockfile, runtime versions, shared contracts, Prisma schema/migrations/seed, CI/startup scripts, integration and final acceptance | Reproducible project and coherent integrated behavior |
| A — domain worker | `src/server/points/`, `src/server/achievements/`, associated domain/integration tests | Ledger, scoring, caps, levels, badges, historical credentials |
| B — identity/privacy worker | `src/server/auth/`, `src/server/privacy/`, public verification DAL, auth callback handlers and identity integration tests | Google/LinkedIn sign-in, explicit linking, sessions, authorization, privacy-safe DTOs |
| C — experience worker | Member/admin/credential/verification pages, components, RO/EN catalogs, view models, accessibility and browser-flow tests | Accessible responsive UI consuming the frozen services |

O owns `src/contracts/` and all shared-file edits. Workers request schema or dependency changes instead of concurrently changing shared files. C owns page markup, including `/verify/[publicId]/page.tsx` and its no-cache/dynamic declarations specified by B. B owns the public verification lookup, minimal DTO construction, private credential read/share authorization, onboarding, and linking services. A owns issuance and its immutable snapshots. C’s view models contain presentation logic only. Authentication callback route files belong to B; non-auth mutation handlers belong to O and delegate to A/B services. Freeze the exact file map before dispatch.

All workers share the current filesystem. Use disjoint file ownership, not concurrent merges or independent package installs. Do not reset another worker’s changes. If a separate checkout becomes necessary, O coordinates it explicitly.

Every assignment states: objective, allowed files, dependencies, contract version, invariants, acceptance cases, and required handoff. A handoff reports files changed, public interfaces, checks run with results, limitations, and integration risks. An attempted command is not evidence that a check passed.

On a blocker, report the exact missing input and continue independent work. Only O changes scope or integrates a contract revision. Do not silently substitute fake login for real OAuth, weaken privacy, or bypass a failed ledger test to meet the deadline.

## 3. Execution waves and gates

### Wave 0 — establish the foundation

O inspects applicable repository instructions and remote access, obtains the actual repository without overwriting local work, and verifies its contents. Do not initialize a competing repository before checking the supplied remote. Existing implementation, if present, changes the plan through an explicit adaptation.

O selects mutually compatible supported versions, pins the runtime and package manager, creates the schema and typed contracts, and establishes PostgreSQL-backed test isolation. Keep a single Next.js application and PostgreSQL database: no microservices, message broker, Redis, or materialized balance cache for this MVP. O provides repeatable database-role bootstrap with separate migration-owner and restricted runtime connections (`MIGRATION_DATABASE_URL` and `DATABASE_URL`); only the migration step receives owner credentials. CI tests immutable-record protections through the runtime connection.

B starts the provider feasibility check immediately. C may build against typed fictional fixtures while A/B implement services; fixtures must not remain the production data path.

Gate G0: schema and service/error contracts approved by O, reproducible startup skeleton, provider configuration requirements documented, file ownership assigned. Before locking the auth library, B time-boxes an adapter feasibility spike proving explicit linking and a single transactional account/identity/settings/audit finalization boundary. Independently wrapped adapter calls are insufficient; inject an audit failure to prove the complete operation rolls back. Report incompatibility early instead of extending an unbounded custom-auth project.

### Wave 1 — execute three lanes

- A: ledger correctness first, then configurable rules, levels, badges, and credential issuance.
- B: real sign-in and explicit identity linking first, then role/ownership guards and privacy-safe verification.
- C: sign-in/onboarding states, dashboard, admin simulator/settings, credential flow, privacy settings, verification view, translations.

Integrate a thin vertical slice early: real sign-in → simulated activity → ledger → dashboard. Do not wait for all pages or all rules to integrate.

Gate G1: Google and LinkedIn sign-in each work with configured tester accounts; Google → Connect LinkedIn preserves the same application user; LinkedIn sign-in skips Connect LinkedIn. If provider setup is unavailable, report this gate as incomplete while continuing domain/UI work.

Gate G2: concurrent/repeated activity cannot duplicate points, audit failure rolls back the award, and three simulated activities reach the next level.

### Wave 2 — integrate and review

O wires mutation handlers and services and resolves contract drift. Reassign a completed worker to independent verification: B reviews domain failure cases, A reviews auth/linking and privacy tests, C runs the full browser acceptance flow. Authors fix their own findings; they do not self-certify high-risk behavior without another reviewer.

Gate G3: hidden-profile and minor privacy checks pass, credential history survives reversals, all live UI paths use services, and no privileged behavior is enforced only by hidden buttons.

### Wave 3 — freeze and hand over

Stop optional work. O verifies one-command startup from a clean checkout/database, required automated checks, RO/EN and 360 px UI, README, MIT license, dependency licenses, environment template, known limitations, and five-minute demo instructions. Include the brief’s mentor acceptance and technical handover steps.

Gate G4: a second person or worker follows the README successfully; all required flows have evidence; external prerequisites and unresolved failures are explicitly listed. No push, merge, or deployment is implied by completion of this planning task.

## 4. OAuth setup is a prerequisite

The user confirmed that neither provider application is configured yet.

The human project owner must create or authorize the provider applications and supply credentials through local environment variables or an approved secret store. Agents may prepare exact instructions and callback URLs; they must not invent credentials, request secrets in chat, or claim provider approval is complete.

Setup checklist:

1. Establish the final local application origin and auth callback paths.
2. Create a Google web OAuth client; configure consent/test-user access and exact redirect URLs.
3. Create a LinkedIn developer application and enable/request the Sign in with LinkedIn using OpenID Connect product. Its availability is a hard prerequisite for live LinkedIn sign-in. [LinkedIn OIDC setup](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2)
4. Verify each provider accepts the chosen local development callback. Where HTTPS is required, configure a documented local HTTPS origin; do not silently introduce public hosting or a tunnel.
5. Add placeholders for client IDs, client secrets, auth/session secret, application origin, separate migration/runtime database URLs, and business timezone to `.env.example`. Provider variable names follow the selected auth library.
6. Document test-user access, cancellation/error behavior, and live verification steps. Provider secrets and real identities stay out of artifacts.

After the one-time configuration, the documented startup command boots the application and database, applies migrations, and loads fictional seed data without overwriting real tester records. Live OAuth additionally needs network access and valid provider configuration; do not describe it as an offline, configuration-free demo.

## 5. Architecture and data boundaries

Use TypeScript, Next.js App Router, PostgreSQL, Prisma, Zod, and one maintained authentication library with both providers and explicit linking support. B proves provider and linking compatibility before O locks the dependency version. Follow the documentation for the pinned versions; do not mix examples from incompatible Prisma or auth-library generations.

Prefer server components for reads and a small set of server-side mutation handlers/actions. HTTP handlers are adapters; domain rules live in services. Avoid internal HTTP calls from server code to the same application. ORM access stays in server modules, never client components.

Build a server-only data-access layer that applies authorization and returns minimal DTOs. Treat every server action as a callable entry point, including one whose UI button is hidden. [Next.js data security](https://nextjs.org/docs/app/guides/data-security)

Preserve the common `Branch`, `User`, `UserRole`, `AuditLog`, and `PointTransaction` names and fields. Roles remain the brief’s enum and branch-scoped grants; do not replace them with a separate member/admin role model. OAuth users default to PARTICIPANT. ADMIN is assigned through a documented local provisioning command to an explicitly identified account, never through provider claims, an email-domain heuristic, or a public signup option.

Compatible module-owned tables:

- PointRule: immutable activity identity/code, positive integer award, enabled flag, optional daily positive-points cap, settings version.
- Level: stable level identity/number, display label, threshold, credential milestone flag. Thresholds start at zero and strictly increase.
- Badge and UserBadge: rule type/parameters and immutable issuance; unique `(userId, badgeId)`.
- Credential: owner, milestone identity, random public ID, issuance time, issuance-level/label/threshold/issuer snapshots, reserved nullable `revokedAt`; unique `(userId, milestoneId)` and public ID.
- ProfileSettings: one per user, public visibility and onboarding status (`PENDING_AGE`, `BLOCKED_CONSENT`, `ACTIVE`); private by default.
- Auth-library identity/session tables: adapt to the existing User relation. Enforce unique `(provider, subject)` or the adapter’s equivalent provider-account key, and unique `(userId, provider)` so each user has at most one identity per provider in this MVP.
- AwardMetadata: one-to-one with PointTransaction, recording applied rule/version and activity identity without changing common ledger fields.
- PointReversal: unique original transaction reference plus unique correction transaction reference; supports exactly one full reversal per positive award.

Useful indexes: PointTransaction `(userId, createdAt, id)` for stable cursor pagination; user/rule/time metadata lookups for caps; unique positive activity identity; Credential public ID; identity provider/subject. Add raw SQL migrations where PostgreSQL partial indexes are needed and verify migrations against the pinned Prisma version.

Use foreign keys with restrictive deletion for users and issued records. The ledger has no mutable balance field. Do not add a generic event engine, CQRS framework, repository framework, or queue for two badge predicates and a handful of levels.

## 6. Ledger invariants and concurrency contract

Retain the shared signature:

```ts
awardPoints(userId, points, reason, source, sourceId, idempotencyKey)
```

It is a server-only service primitive, not a public endpoint or remotely callable server action. Bind trusted actor context to the service on the server while preserving this positional signature. Browser adapters accept validated activity identifiers, derive points/reason/source/key from server rules and synthetic activity records, and authorize the actor before calling it. The primitive revalidates the passed amount against the locked rule/version inside its transaction; a stale amount returns `RULE_CHANGED`, allowing one bounded adapter retry. Do not record stale points against a newer rule version. For an existing canonical activity key, the trusted adapter reuses the original persisted award payload rather than deriving a new amount from changed settings. A member must not invent an activity or award themselves arbitrary points.

Technical invariants:

1. Points are bounded nonzero integers; positive awards follow enabled server rules. A separate authorized reversal path produces negative entries.
2. PointTransaction and AuditLog are append-only; UserBadge/Credential issuance records are immutable in this MVP. PostgreSQL permissions/migration guards reject application UPDATE/DELETE; fixture resets recreate the isolated test database rather than mutate the ledger. Runtime credentials must not be a superuser/table owner that can disable those guards.
3. Balance is `SUM(points)`. Negative balances are allowed and displayed honestly; level floors at level 1 and progress displays zero below the first threshold.
4. Database uniqueness enforces idempotency. An identical key and payload returns the original transaction with `replayed: true`; changed user/amount/reason/source/sourceId returns `IDEMPOTENCY_CONFLICT` without mutation. Replay does not create another success audit or re-evaluate milestones.
5. One real activity can earn points only once even with a changed request key. Use a unique positive-award `(userId, source, sourceId)` constraint; sourceId identifies a genuine occurrence, not merely a generic course or game type. Canonical keys follow the brief’s `<source>:<id>:<user>` convention; freeze source/key aliases centrally.
6. Every award and correction acquires the same existing target User row lock (`FOR NO KEY UPDATE`, with no primary-key mutation) within its transaction before checking totals/caps. Use READ COMMITTED with the user lock acquired before dependent reads; no in-memory mutex. This serializes user awards across processes while avoiding unnecessary conflicts with foreign-key key-share locks. [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html)
7. Insert the ledger row, new achievements, and all success audit entries in one transaction. Any failure rolls back everything. Pass the transaction handle to helpers; keep provider/network calls outside it. [Prisma transactions](https://www.prisma.io/docs/orm/fundamentals/transactions)
8. A global idempotency-key collision can race across different user locks. Catch unique conflicts outside the rolled-back transaction, reread the existing record, and compare the payload; do not continue using a failed transaction. Bound retries to recognized transient database failures only.
9. A daily cap is a per-user/per-rule positive-points budget for the calendar day in `Europe/Bucharest`. After acquiring the user lock, capture one database wall-clock instant and use it both for the inserted createdAt and explicit UTC day bounds, including daylight-saving changes. Do not mix a transaction-start timestamp from before a long lock wait with a later day window. Reject the entire award if the budget is insufficient; no partial awards. Corrections do not replenish allowance.
10. Lock order is target User → PointRule shared row lock → configuration reads → writes. Rule updates exclusively lock the same rule row; no rule-first-then-user writer path is permitted. Read all level thresholds in one query and update the complete threshold set atomically, so awards see a coherent old or new configuration. Snapshot the applied rule version in metadata; settings changes affect future awards, never historical amounts. Replay comparison occurs before current-rule evaluation.

Full reversal requires ADMIN, an original positive transaction ID, a nonempty reason, and a deterministic correction key. Read the original amount server-side; reject arbitrary negative amounts. An exact retry returns the original correction with `replayed: true`; changed payload under its key returns `IDEMPOTENCY_CONFLICT`; an attempt using a different correction key after full reversal returns `ALREADY_REVERSED`. Insert the negative row, reversal relation, and audit together under the same user lock. Existing awards remain issued. Badge predicates for future issuance count distinct eligible, non-reversed activities.

Rule/level updates, privacy changes, onboarding changes, explicit role provisioning, and administrative mutations also append their success audit in the mutation’s transaction. A owns domain audit writes; B owns identity/privacy/onboarding audit writes; O’s adapters never write a second success audit independently.

Current level uses current thresholds. New positive awards evaluate all reached but unissued milestones, including jumps over levels. A rule/threshold edit does not retroactively grant or revoke awards; the next new eligible positive award evaluates any newly satisfied milestone. This intentionally avoids an asynchronous backfill job. Duplicate retries and negative corrections do not mint new achievements.

## 7. Identity, linking, and onboarding invariants

Use authorization-code OIDC through the selected library. Require state validation, appropriate PKCE/nonce protection for each supported provider flow, verified token signatures/issuer/audience/expiry, exact callback origins, safe internal return paths, and standard CSRF protections. B must test the actual provider configuration rather than disable a failed check.

Provider identity is `(provider, sub)`, never email. Google explicitly identifies `sub` as the stable account key. Keep automatic email-based provider merging disabled. [Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect) [Auth.js provider-linking behavior](https://authjs.dev/reference/core/providers)

- Sign-in resolves an existing linked identity; linking attaches a second identity to the currently authenticated application user. Ordinary sign-in, even while a session exists, must never silently link an identity. Only an explicit `beginAccountLink` intent permits linking; test the library’s default callback behavior.
- Linking requires an authenticated user and recent reauthentication through an already-linked identity belonging to that same user. Bind a short-lived, single-use intent to that user, initiating session, provider, and safe return path. Revalidate it at finalization; do not replace the initiating user/session during the link. Database uniqueness prevents concurrent links from attaching two different LinkedIn identities. Repeating an already completed link for the same identity returns the existing linked state safely; replaying its consumed callback authorization is rejected.
- Reject an identity already owned by another user. Never transfer its ledger or silently create a replacement user during linking.
- Same-email login collisions prompt the user to sign in through their existing provider and explicitly link. Do not auto-merge.
- LinkedIn email and email_verified can be absent. Existing identity login and account linking still work by subject. For a brand-new identity that cannot satisfy the shared required unique email, do not fabricate an address: stop onboarding with a recoverable instruction to sign in through Google and connect LinkedIn from that account. Handle email uniqueness conflicts without exposing another account’s details. [LinkedIn identity claims](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2)
- Request only `openid profile email`. Store provider linkage and minimal identity data; discard access/ID tokens after required validation/profile retrieval unless the chosen adapter needs temporary storage. Do not request profile-write scopes or refresh tokens for manual credential sharing.
- Sessions use HttpOnly cookies, SameSite protection, HTTPS Secure cookies where applicable, bounded expiry, and server-side invalidation on logout. Prefer opaque sessions with database storage for this MVP. Resolve roles from the database, never browser inputs or cached provider claims.
- Complete provider exchanges and claim validation before database finalization. New account finalization creates the application User, private onboarding settings, identity link, and success audit in one transaction. Explicit linking finalization inserts only the link and its audit while preserving the original user/session. Prove these boundaries through the G0 adapter spike; separate `createUser`/`linkAccount` transaction wrappers do not satisfy them. No network calls inside those transactions.
- Remove the public test-user switcher. Automated tests may inject identities through a test-only adapter that cannot be enabled in the normal product build. Do not impersonate a provider login in the delivered UI.

OAuth does not establish age or guardian consent. All new users start private in `PENDING_AGE`; do not infer age from a provider photo/name. `completeOwnOnboarding({ birthDate: 'YYYY-MM-DD' })` validates the date server-side, writes the shared User.birthDate, and transitions to ACTIVE for ages 16+ or BLOCKED_CONSENT for under 16. The shared field remains optional for integration compatibility, but unknown age cannot activate a new self-service account. Date-only age calculation uses the documented business calendar and rejects future/impossible dates.

PENDING_AGE and BLOCKED_CONSENT sessions may only read/complete their own onboarding, read a minimal account status, or sign out; all member/admin mutation and sharing services enforce ACTIVE, including the target of an admin activity simulation. Consent-blocked sessions cannot publish via a direct setter. The brief requires parental consent for under-16 onboarding: block self-service activation until the project owner approves a guardian-consent process. That workflow is outside this MVP. Synthetic 15/17-year-old fixtures remain available only in isolated test/demo data, with fictional policy states; never use real minors for live provider testing. Completing onboarding always leaves visibility private. B owns these transitions and guards; C owns the form.

## 8. Credential state machine and privacy

Derive sharing state from stored identities and credential ownership, not the current provider name or a browser boolean:

```text
Google sign-in, LinkedIn absent
  -> credential detail -> Connect LinkedIn
  -> successful explicit link -> same app user -> credential detail
  -> copy fields / Add to profile

LinkedIn sign-in OR LinkedIn already linked
  -> credential detail -> copy fields / Add to profile
```

Cancellation or error keeps the original session/account/credential intact. Preserve a safe internal return path; do not open LinkedIn’s external credential form automatically inside the account-link callback. After return, the user explicitly selects Add to profile.

The server-side action that prepares LinkedIn credential fields requires owner access and a stored LinkedIn link. C hides/disables the action consistently, but B enforces the same rule for direct requests. LinkedIn link expiry as an OAuth access token is irrelevant when the app makes no ongoing LinkedIn API calls; the UI describes a linked identity, not a verified live profile-write connection.

Issuance happens regardless of authentication provider and regardless of profile visibility. Store immutable issuance-level/label/date/issuer facts. Later point reversals or threshold edits do not rewrite them. The current level and the level earned on a credential must have separate labels in the UI.

Public verification checks current owner visibility on every request. Use a cryptographically random public ID, at least 128 bits of entropy. Hidden and unknown records return the same generic unavailable response/status. Mark responses private/no-store and force dynamic lookup using the pinned framework’s APIs. No identity in hidden-page body, serialized data, metadata, Open Graph tags, JSON-LD, error messages, or logs. Do not statically generate these pages or cache public verification data across requests.

The public DTO allows only credential title, permitted display name, recorded issuance level, issue date, ROSPIN issuer, and random public ID. Exclude email, DOB, provider identifiers, user IDs, balance, history, and private links. Owners can still view private credential details.

Hiding prevents future public responses from disclosing identity; it cannot erase content already copied to LinkedIn or viewed/saved by someone else. LinkedIn entries remain user-managed. Do not show “published successfully” because an external form opened; the app has no confirmation of publication.

## 9. Frozen service and route contracts

O writes concrete TypeScript DTO/error definitions before dispatch; these are the minimum boundaries:

```ts
type Provider = 'google' | 'linkedin';
type DomainErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'VALIDATION_FAILED'
  | 'NOT_FOUND' | 'IDEMPOTENCY_CONFLICT' | 'ACTIVITY_ALREADY_AWARDED'
  | 'DAILY_CAP_EXCEEDED' | 'ALREADY_REVERSED' | 'RULE_CHANGED'
  | 'PROVIDER_LINK_REQUIRED' | 'IDENTITY_ALREADY_LINKED'
  | 'ONBOARDING_REQUIRED' | 'TEMPORARY_FAILURE';

// Context is resolved/bound on the server; never accepted from browser JSON.
getOwnDashboard(): Promise<DashboardDTO>;
getOwnHistory(cursor?: string): Promise<HistoryPageDTO>;
completeOwnOnboarding(input: { birthDate: string }): Promise<OnboardingDTO>;
simulateActivity(input: SimulatedActivityInput): Promise<AwardResult>; // ADMIN only
reverseAward(originalId: string, reason: string): Promise<ReversalResult>; // ADMIN only
updatePointRule(input: RuleUpdateInput): Promise<PointRuleDTO>; // ADMIN only
updateLevels(input: LevelUpdateInput): Promise<LevelDTO[]>; // ADMIN only
setOwnProfileVisibility(visible: boolean): Promise<ProfileSettingsDTO>;
getPrivateCredential(id: string): Promise<CredentialDTO>; // owner or ADMIN read
prepareLinkedInCredential(id: string): Promise<LinkedInFieldsDTO>; // owner + linked
getPublicCredential(publicId: string): Promise<PublicCredentialDTO | null>;
beginAccountLink(provider: Provider, safeReturnPath: string): Promise<Redirect>;
```

AwardResult contains persisted transaction identity and amount plus `replayed`. DashboardDTO separately supplies current balance/level/progress and historical awards; replay responses must not pretend historical dashboard totals are a newly applied award. Preserve dates as ISO strings at the client boundary, and return no ORM objects/tokens.

| Surface | Access and behavior |
| --- | --- |
| `/sign-in` | Google and LinkedIn sign-in; configured-provider errors are explicit |
| Auth library callback routes | Provider state/token validation; distinct sign-in/link intent |
| `/onboarding` | Authenticated pending account; age-policy completion |
| `/dashboard` | Own current progress, badges, credentials, paginated history |
| `/settings/accounts` | Own provider status and explicit linking; no account merge/unlink MVP |
| `/settings/privacy` | Own visibility; no publishing implicit in onboarding or linking |
| `/admin` | ADMIN only; fictional activity simulator, rule/level configuration, full reversals |
| `/credentials/[id]` | `getPrivateCredential`: owner/admin read; only owner can prepare sharing through their linked identity |
| `/verify/[publicId]` | Public, minimal DTO and live privacy decision |

Mutations use POST/server actions with Zod validation, size/range limits, same-origin/CSRF checks, server authorization, and stable error codes translated by C. Admin target-user selection never grants a participant cross-user access. Branch-scoped roles do not acquire global point-administration rights by default.

## 10. Verification matrix

Use focused domain tests, real PostgreSQL integration tests for locking/constraints, and browser tests for user flows. Mocked ORM tests cannot prove the concurrency invariants. Test providers use a test-only adapter; real Google/LinkedIn smoke tests remain a separate required gate and cannot be replaced by those mocks.

| Case | Required evidence |
| --- | --- |
| Three activities award 40 + 30 + 30 | Balance 100, current level 2, one credential milestone issued |
| Ten concurrent identical requests | One positive ledger row, one award audit, one issuance per applicable milestone |
| Same key, changed payload | Conflict and no additional state |
| Same activity, different keys | One positive award only |
| Concurrent distinct awards at daily cap | No overspend; whole excess award rejected |
| Injected audit/credential failure | No partial points or awards persisted |
| Full reversal repeated/concurrent | Exactly one correction; amount read from original |
| Reversal below threshold | Current level falls, earned badges/credential snapshots remain |
| Rule/threshold edit and replay | No historical mutation, no duplicate side effects; new awards use new settings |
| Rule edited between adapter read and award | Stable RULE_CHANGED/retry, no stale amount against a new rule version |
| Cap day boundary / DST | Correct Europe/Bucharest day window; corrections do not refund cap |
| Direct member request to admin actions | Server denies; no database mutation |
| Google sign-in then LinkedIn link | Same User ID, same ledger, same credentials; sharing enabled only after link |
| LinkedIn sign-in / linked Google session | No redundant Connect LinkedIn step |
| Same-email unlinked provider | No automatic merge or unauthorized sign-in |
| Provider subject already linked elsewhere | Safe failure, no identity transfer or account mutation |
| Cancelled, stale, replayed, wrong-session callback | Original session preserved; no identity link mutation |
| Normal sign-in while another session exists | No implicit linking; explicit intent remains the only linking path |
| OAuth finalization audit failure | No partial User/settings/identity creation or partial explicit link |
| LinkedIn email missing | Existing identity/linking works; new-account fallback is recoverable |
| Provider token/secret handling | No tokens/codes/secrets in client props, application logs, or committed files |
| Private/unknown/minor verification | Same unavailable response; no identity in body or metadata |
| Public → hidden → same URL | Fresh request immediately stops disclosing identity; no stale server cache |
| Cross-user credential IDs | Private details and sharing fields remain inaccessible |
| Google user before connecting LinkedIn | Direct sharing-field preparation denied; credential itself remains earned |
| Pending/blocked onboarding and age boundaries | Cannot bypass activation with direct calls or admin-target awards; ages 15/16/17/18 behave as specified |
| Runtime database permissions | UPDATE/DELETE of ledger/audit/issuance records fails through the actual runtime connection |
| RO/EN, keyboard, 360 px | Acceptance flow usable with translated labels, focus, contrast and validation states |
| Fresh startup | README command works after explicit provider setup; migrations/seed repeat safely |

Seed demo: event 40, course completion 30, game result 30; levels 1/2/3 at 0/100/250; credential at level 2; badges for first event and three distinct course completions. Seed null caps initially; finite caps are configured in focused tests. Seed every common role plus fictional 15/17-year-old policy fixtures. Never attach a real provider identity to a privileged seed user automatically.

## 11. Scope, risks, and completion

Required: both real sign-in providers, mandatory Google-first LinkedIn connection, safe account linking, append-only ledger, concurrency-safe idempotency/activity uniqueness, rule settings, levels, two badge predicates, milestone credentials, privacy, server authorization/audit, RO/EN responsive UI, automated checks, and handover.

Defer: account unlinking/merging, email-verification service, parental-consent verification workflow, streaks, leaderboards, Open Badges export, revocation UI, automatic LinkedIn profile writes, real activity ingestion, deployment, background workers, and cached/materialized balances.

If the deadline is tight, simplify visual embellishments and admin ergonomics first. Do not cut OAuth/linking correctness, public privacy enforcement, transaction safety, or the acceptance tests. Report provider-product approval/configuration as an external dependency, not an engineering task the agents can guarantee will finish within the time window.

O delivers the integrated source, checks/results, clean-start instructions, documented auth configuration, brief acceptance steps and five-minute demo, license/dependency list, known issues and next steps. OAuth configuration, live sign-in, and externally reachable verification must never be reported as completed without evidence; local verification URLs are not externally usable LinkedIn proof until a separately authorized hosting step.

## 12. New change request: event managers and volunteer time

This request intentionally extends the original Module 6 scope into event/volunteer administration. It does not imply implementing the full QR check-in module. Preserve the existing OAuth, privacy, ledger, and historical-credential behavior.

Baseline before this extension:

- Credential details already contain a LinkedIn connection/share panel, copy fields, and Add to profile link. The server requires credential ownership and a stored LinkedIn identity. This shares an earned level credential; it does not synchronize a numeric balance to LinkedIn.
- Seed rules award 40 for event check-in, 30 for a course completion, 30 for a validated game, and 50 for a volunteering shift. These are demo values, not point amounts mandated by the brief.
- The schema has no Event, EventAssignment, or volunteer time-entry models, no importance weighting, and no dedicated event-manager role. Existing STAFF_EVENIMENT and branch coordinator grants must not silently acquire new manager permissions.

Requested capabilities:

1. A dedicated event-manager permission, assigned by ADMIN through the existing application identity system, using the existing Google/LinkedIn login.
2. A maximum of two managed events at a time.
3. Event-specific volunteer assignments and importance/responsibility settings.
4. A global sixteen-hour maximum per volunteer per business day across all events.
5. Extra points awarded by a manager only within the manager's authorized volunteer/event scope.

Confirmed policy and implementation choices:

- A manager may have any number of scheduled events, with no more than two overlapping at an instant; adjacent end/start times do not overlap. Include completed historical schedules and exclude cancelled schedules.
- Importance uses admin-configured point multipliers; initial tiers are Standard ×1, Important ×1.5, Critical ×2. Global base rate starts at 60 points/hour, adjustable by ADMIN from 1 to 60.
- Daily time is capped at sixteen elapsed hours across every event in Europe/Bucharest. Pending and approved entries reserve the budget, overlaps/future/out-of-event work are rejected, and a single submission is also bounded to sixteen hours. Rejection releases pending time; a ledger reversal does not release approved time.
- Volunteers submit completed intervals; the event manager approves or rejects with a reason. Submission snapshots pricing and award computation. Approval commits work review, ledger, achievements and audit together.
- Managers may grant a one-off bonus or a prospective timed multiplier on their own event assignments, with a reason and no self-award. Initial ADMIN-editable limits are 200 per bonus, 1,000 manager bonus points/day across events, a ×3 temporary multiplier, and a 24-hour boost window. Boosts cannot stack and must remain inside the event. These numeric reward defaults are implementation choices; the sixteen-hour cap and two-event overlap cap are fixed user requirements.
- Levels run from 1 through 100. Transition cost is 100 points plus 25 per preceding transition: thresholds 0,100,225,375,…131175. Production updates require all 100 levels and increasing marginal costs. Credential snapshots remain immutable; initial milestones are 2,5,10,20,50,100.

Implemented technical contracts:

- Module-owned Event, EventAssignment, VolunteerTimeEntry, ImportanceTier, EventSettings, ManagerBonus and TimedMultiplier records carry explicit states, foreign keys, uniqueness, manager ownership, and server-side validation. EVENT_MANAGER extends the role enum compatibly; existing common fields and roles remain intact.
- Enforce event allocation and any overlap rule inside a database transaction with a stable manager lock; counting then inserting without a shared lock is insufficient under concurrent requests. Define a global lock order where operations touch both manager and volunteer rows.
- Treat importance and scoring settings as versioned data. If importance changes earnings, preserve the effective rate/weight on approved work so later edits cannot rewrite history. Calculate using integer minutes and fixed-point weights with a documented rounding rule; splitting one shift into multiple entries must not increase points.
- Validate start/end order, event membership, overlapping time entries, timezone/day boundaries, cross-midnight work, and the chosen aggregate daily cap. Reuse the business timezone and per-volunteer serialization strategy. Do not equate the existing positive-points dailyCap with an hours cap.
- Award work-related points only from authorized, validated time approval. Commit the approval, ledger entry, award metadata, achievements, and audit together; retries must not pay twice. Prevent awarding a shift's legacy fixed points in addition to its new time-based points unless explicitly intended.
- The existing ledger validates points against a fixed PointRule amount. Hourly/weighted awards and bounded discretionary bonuses therefore require an explicit pricing-mode extension and trusted server calculation, not bypassing RULE_CHANGED or exposing arbitrary awardPoints to the browser. Preserve the common positional signature and extract a private transaction-aware writer if necessary to avoid separately committed nested transactions.
- Manager bonuses require a unique bonus operation, assigned volunteer and owned event, positive integer amount, reason, configured budget/cap, and no self-award. Scope, allowance consumption, ledger write, and audit are checked atomically. Duplicate retries do not consume allowance twice. Reversals do not replenish manager bonus allowance.
- Existing global ADMIN privileges remain separate. Event-manager access must not permit global scoring edits, other managers' events, unrelated accounts, role grants, or identity management.

Extension agent dispatch (supersedes the original lane file allocation only for this wave):

| Owner | Scope |
| --- | --- |
| O | Final policy decisions, schema/migrations/DB grants, shared DTOs/errors, mutation adapters, integration gates |
| A | New event/assignment/time services and concurrency/day-boundary integration tests |
| B | Pricing-mode extension, scoped manager authorization and bonus service, ledger/approval atomicity tests |
| C | Manager dashboard, event volunteer assignments, importance controls, time and bonus forms, RO/EN and browser flows |

Freeze A/B's shared transaction interface and file ownership before dispatch. Gate the work with tests for simultaneous attempts to exceed two events; unauthorized cross-manager access; duplicate/overlapping/cross-midnight time; global daily limits; historical weighting; bonus budget races; approval/bonus rollback on audit failure; and retained LinkedIn/privacy/credential behavior.

Acceptance evidence is recorded in the implementation handoff after final integrated checks; do not infer real provider login success from test-only seeded sessions. See README for the operational manager/volunteer flow and scoring configuration.

## 13. Extension verification — December 12, 2026

- Prisma schema validation passed. Migration 0004 and restricted-runtime grants applied successfully to the local development database; fictional seeds re-run safely with 100 levels.
- TypeScript checking passed.
- Complete Vitest suite: 14 files, 203 tests passed, including real-PostgreSQL concurrency, idempotency, privacy, pricing snapshots, reversal and audit-rollback tests.
- Production-build Playwright suite: 20 tests passed, including the manager→volunteer→approval→bonus→timed-multiplier flow, unauthorized access, 100-level editor pagination, translations and 360 px layouts.
- Manager detail and mobile manager/admin screenshots visually inspected; no clipping or horizontal overflow observed.
- Tests use isolated databases and fictional session injection through the test CLI, not a public login bypass. Real provider sign-in and externally reachable LinkedIn verification remain unverified by these tests.
- No commit, push or deployment performed. An unrelated concurrent change to OAuth error diagnostics was left intact.
