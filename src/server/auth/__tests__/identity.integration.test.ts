// Identity finalization, explicit linking and callback handling against real PostgreSQL
// (restricted runtime role). Provider exchanges are injected: these tests cover everything after
// the provider has returned verified claims; live OAuth is a separate gate (G1).
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { Prisma } from '../../../generated/prisma/client.ts';
import { handleOAuthCallback } from '../callback.ts';
import { randomToken, sha256Hex } from '../crypto.ts';
import { finalizeLink, finalizeSignIn, type VerifiedClaims } from '../finalize.ts';
import { createLinkIntent } from '../link.ts';
import { sealTransaction } from '../oauth-transaction.ts';
import type { CodeExchange } from '../providers.ts';
import { createSession, resolveActor } from '../session-store.ts';

let db: TestDb;
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

const SECRET = 'integration-secret-0123456789abcdef01234567';
let seq = 0;
const uniq = () => `${Date.now().toString(36)}${++seq}`;

function google(over: Partial<VerifiedClaims> = {}): VerifiedClaims {
  const id = uniq();
  return { provider: 'google', subject: `g-${id}`, email: `person-${id}@example.com`, emailVerified: true, name: 'Ana Test', ...over };
}
function linkedin(over: Partial<VerifiedClaims> = {}): VerifiedClaims {
  const id = uniq();
  return { provider: 'linkedin', subject: `li-${id}`, email: `li-${id}@example.com`, emailVerified: true, name: 'Ana Test', ...over };
}

async function n(table: string, where = 'true', params: unknown[] = []): Promise<number> {
  return (await db.ownerQuery(`SELECT count(*)::int AS n FROM "${table}" WHERE ${where}`, params)).rows[0].n;
}
const TABLES = ['User', 'ProfileSettings', 'Identity', 'UserRole', 'Session', 'AuditLog', 'AccountLinkIntent'];
async function snapshot() {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = await n(t);
  out.consumed = await n('AccountLinkIntent', '"consumedAt" IS NOT NULL');
  return out;
}
const failingAudit = async () => { throw new Error('injected audit failure'); };

async function signedIn(claims: VerifiedClaims) {
  const r = await finalizeSignIn(db.prisma, claims);
  if (r.kind !== 'SIGNED_IN') throw new Error(`expected SIGNED_IN, got ${r.kind}`);
  return r;
}

describe('new-account finalization', () => {
  test('creates exactly User + private PENDING_AGE settings + Identity + PARTICIPANT + Session + audit', async () => {
    const before = await snapshot();
    const c = google();
    const r = await signedIn(c);
    expect(r.isNewUser).toBe(true);
    expect(r.onboardingStatus).toBe('PENDING_AGE');
    const after = await snapshot();
    expect(after.User - before.User).toBe(1);
    expect(after.ProfileSettings - before.ProfileSettings).toBe(1);
    expect(after.Identity - before.Identity).toBe(1);
    expect(after.UserRole - before.UserRole).toBe(1);
    expect(after.Session - before.Session).toBe(1);
    expect(after.AuditLog - before.AuditLog).toBe(1);

    const ps = await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: r.userId } });
    expect(ps).toMatchObject({ profilePublic: false, onboardingStatus: 'PENDING_AGE' });
    const roles = await db.prisma.userRole.findMany({ where: { userId: r.userId } });
    expect(roles.map((x) => [x.role, x.branch])).toEqual([['PARTICIPANT', null]]);
    const ident = await db.prisma.identity.findUniqueOrThrow({ where: { userId_provider: { userId: r.userId, provider: 'google' } } });
    expect(ident.subject).toBe(c.subject);
    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: r.userId } });
    expect(user.email).toBe(c.email!.toLowerCase());
    expect(user.birthDate).toBeNull();

    // Session row stores only the hash of the cookie token.
    expect(r.sessionId).toBe(sha256Hex(r.sessionToken));
    expect(await n('Session', 'id = $1', [r.sessionToken])).toBe(0);
    const actor = await resolveActor(db.prisma, r.sessionToken);
    expect(actor).toMatchObject({ userId: r.userId, sessionId: r.sessionId, onboardingStatus: 'PENDING_AGE' });

    const audit = await db.prisma.auditLog.findFirstOrThrow({ where: { entityId: r.userId, action: 'auth.account_created' } });
    expect(JSON.stringify(audit.details)).not.toContain(c.email!);
  });

  test('injected audit failure rolls back everything (no partial user/settings/identity/role/session)', async () => {
    const before = await snapshot();
    const c = google();
    await expect(finalizeSignIn(db.prisma, c, { deps: { writeAudit: failingAudit } })).rejects.toThrow(/injected/);
    expect(await snapshot()).toEqual(before);
    expect(await n('Identity', 'subject = $1', [c.subject])).toBe(0);
    expect(await n('User', 'email = $1', [c.email])).toBe(0);
    // A retry afterwards succeeds normally.
    expect((await finalizeSignIn(db.prisma, c)).kind).toBe('SIGNED_IN');
  });

  test('existing identity signs in to the same user with a new session', async () => {
    const c = google();
    const first = await signedIn(c);
    const second = await signedIn({ ...c, email: 'changed@example.com', name: 'Other' });
    expect(second.userId).toBe(first.userId);
    expect(second.isNewUser).toBe(false);
    expect(second.sessionId).not.toBe(first.sessionId);
    expect(await n('Identity', '"userId" = $1', [first.userId])).toBe(1);
  });

  test('same email via a different provider does not merge and reveals nothing', async () => {
    const g = google();
    await signedIn(g);
    const before = await snapshot();
    const r = await finalizeSignIn(db.prisma, linkedin({ email: g.email!.toUpperCase() }));
    expect(r).toEqual({ kind: 'EMAIL_IN_USE' });
    expect(await snapshot()).toEqual(before);
  });

  test('LinkedIn without (verified) email: new identity gets a recoverable failure, no fabricated email', async () => {
    const before = await snapshot();
    expect(await finalizeSignIn(db.prisma, linkedin({ email: null, emailVerified: null }))).toEqual({ kind: 'EMAIL_REQUIRED' });
    expect(await finalizeSignIn(db.prisma, linkedin({ emailVerified: false }))).toEqual({ kind: 'EMAIL_REQUIRED' });
    expect(await finalizeSignIn(db.prisma, linkedin({ emailVerified: null }))).toEqual({ kind: 'EMAIL_REQUIRED' });
    expect(await snapshot()).toEqual(before);
  });

  test('LinkedIn without email: an existing (linked) identity still signs in by subject', async () => {
    const g = await signedIn(google());
    const li = linkedin();
    const intent = await createLinkIntent(db.prisma, (await resolveActor(db.prisma, g.sessionToken))!, 'linkedin', '/settings/accounts');
    if (intent.kind !== 'CREATED') throw new Error(intent.kind);
    expect((await finalizeLink(db.prisma, { claims: { ...li, email: null, emailVerified: null }, linkToken: intent.token, sessionToken: g.sessionToken })).kind).toBe('LINKED');
    const again = await signedIn({ ...li, email: null, emailVerified: null });
    expect(again.userId).toBe(g.userId);
  });

  test('concurrent first sign-ins of one identity create a single user', async () => {
    const c = google();
    const rs = await Promise.all(Array.from({ length: 10 }, () => finalizeSignIn(db.prisma, c)));
    expect(rs.every((r) => r.kind === 'SIGNED_IN')).toBe(true);
    const ids = new Set(rs.map((r) => (r.kind === 'SIGNED_IN' ? r.userId : r.kind)));
    expect(ids.size).toBe(1);
    expect(await n('Identity', 'subject = $1', [c.subject])).toBe(1);
  });
});

test('driver adapter reports unique violations as P2002 (relied on by race handling)', async () => {
  const c = google();
  const r = await signedIn(c);
  const err = await db.prisma.identity.create({ data: { userId: r.userId, provider: 'google', subject: c.subject } }).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  expect((err as { code: string }).code).toBe('P2002');
});

describe('explicit linking', () => {
  async function googleUserWithIntent(returnPath = '/credentials/abc') {
    const g = await signedIn(google());
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    const intent = await createLinkIntent(db.prisma, actor, 'linkedin', returnPath);
    if (intent.kind !== 'CREATED') throw new Error(intent.kind);
    return { g, actor, intent };
  }

  test('Google user links LinkedIn: same user id, same session, only Identity + audit inserted', async () => {
    const { g, intent } = await googleUserWithIntent();
    const before = await snapshot();
    const li = linkedin({ email: null, emailVerified: null }); // linking works by subject even without email
    const r = await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken });
    expect(r).toEqual({ kind: 'LINKED', userId: g.userId, provider: 'linkedin', alreadyLinked: false, returnPath: '/credentials/abc' });
    const after = await snapshot();
    expect(after.Identity - before.Identity).toBe(1);
    expect(after.AuditLog - before.AuditLog).toBe(1);
    expect(after.User).toBe(before.User);
    expect(after.Session).toBe(before.Session);
    expect(after.consumed - before.consumed).toBe(1);
    const actor = await resolveActor(db.prisma, g.sessionToken);
    expect(actor?.userId).toBe(g.userId); // original session still valid
    // Later LinkedIn sign-in resolves to the same application user.
    expect((await signedIn(li)).userId).toBe(g.userId);
  });

  test('injected audit failure rolls back the link and leaves the intent unconsumed', async () => {
    const { g, intent } = await googleUserWithIntent();
    const before = await snapshot();
    const li = linkedin();
    await expect(finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken },
      { deps: { writeAudit: failingAudit } })).rejects.toThrow(/injected/);
    expect(await snapshot()).toEqual(before);
  });

  test('identity owned by another user → IDENTITY_ALREADY_LINKED with no mutation', async () => {
    const other = linkedin();
    const otherUser = await signedIn(other);
    const { g, intent } = await googleUserWithIntent();
    const before = await snapshot();
    const r = await finalizeLink(db.prisma, { claims: other, linkToken: intent.token, sessionToken: g.sessionToken });
    expect(r).toEqual({ kind: 'IDENTITY_ALREADY_LINKED' });
    expect(await snapshot()).toEqual(before);
    const owner = await db.prisma.identity.findUniqueOrThrow({ where: { provider_subject: { provider: 'linkedin', subject: other.subject } } });
    expect(owner.userId).toBe(otherUser.userId);
  });

  test('user who already has a different LinkedIn identity cannot attach a second one', async () => {
    const { g, intent } = await googleUserWithIntent();
    await finalizeLink(db.prisma, { claims: linkedin(), linkToken: intent.token, sessionToken: g.sessionToken });
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    // createLinkIntent short-circuits because LinkedIn is already linked.
    expect((await createLinkIntent(db.prisma, actor, 'linkedin', '/x')).kind).toBe('ALREADY_LINKED');
  });

  test('repeating a completed link of the same identity returns linked state; replaying the consumed intent is rejected', async () => {
    const { g, actor, intent } = await googleUserWithIntent();
    const li = linkedin();
    expect((await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken })).kind).toBe('LINKED');
    const before = await snapshot();
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken }))
      .toEqual({ kind: 'REJECTED', reason: 'INTENT_CONSUMED' });
    expect(await snapshot()).toEqual(before);
    // A fresh intent for the same, already-linked identity (inserted directly, since
    // createLinkIntent would short-circuit) returns the existing linked state safely.
    const token = randomToken();
    await db.prisma.accountLinkIntent.create({ data: {
      id: sha256Hex(token), userId: g.userId, sessionId: actor.sessionId, provider: 'linkedin',
      returnPath: '/x', expiresAt: new Date(Date.now() + 60_000),
    } });
    const r = await finalizeLink(db.prisma, { claims: li, linkToken: token, sessionToken: g.sessionToken });
    expect(r).toMatchObject({ kind: 'LINKED', userId: g.userId, alreadyLinked: true });
    expect(await n('Identity', '"userId" = $1', [g.userId])).toBe(2);
  });

  test('expired, unknown, wrong-session and wrong-provider intents are rejected; session preserved', async () => {
    const { g, intent } = await googleUserWithIntent();
    const stranger = await signedIn(google());
    const sameUserOtherSession = await createSession(db.prisma, g.userId, 'google');
    const before = await snapshot();
    const li = linkedin();
    const later = new Date(Date.now() + 11 * 60_000);
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken }, { now: later }))
      .toEqual({ kind: 'REJECTED', reason: 'INTENT_EXPIRED' });
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: randomToken(), sessionToken: g.sessionToken }))
      .toEqual({ kind: 'REJECTED', reason: 'INTENT_INVALID' });
    expect(await finalizeLink(db.prisma, { claims: google(), linkToken: intent.token, sessionToken: g.sessionToken }))
      .toEqual({ kind: 'REJECTED', reason: 'PROVIDER_MISMATCH' });
    // Another session of the SAME user, and a session of another user.
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: sameUserOtherSession.token }))
      .toEqual({ kind: 'REJECTED', reason: 'WRONG_SESSION' });
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: stranger.sessionToken }))
      .toEqual({ kind: 'REJECTED', reason: 'WRONG_SESSION' });
    expect(await finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: null }))
      .toEqual({ kind: 'REJECTED', reason: 'WRONG_SESSION' });
    expect(await snapshot()).toEqual(before);
    expect((await resolveActor(db.prisma, g.sessionToken))?.userId).toBe(g.userId);
  });

  test('concurrent link callbacks with one intent attach exactly one identity', async () => {
    const { g, intent } = await googleUserWithIntent();
    const li = linkedin();
    const rs = await Promise.all(Array.from({ length: 5 }, () =>
      finalizeLink(db.prisma, { claims: li, linkToken: intent.token, sessionToken: g.sessionToken })));
    expect(rs.filter((r) => r.kind === 'LINKED' && !r.alreadyLinked)).toHaveLength(1);
    expect(await n('Identity', '"userId" = $1 AND provider = $2', [g.userId, 'linkedin'])).toBe(1);
  });

  test('linking requires recent authentication in the current session', async () => {
    const g = await signedIn(google());
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    const r = await createLinkIntent(db.prisma, actor, 'linkedin', '/settings/accounts', new Date(Date.now() + 11 * 60_000));
    expect(r).toEqual({ kind: 'REAUTH_REQUIRED', provider: 'google', returnPath: '/settings/accounts' });
    expect(await n('AccountLinkIntent', '"userId" = $1', [g.userId])).toBe(0);
  });

  test('intent stores only a hash, binds user/session/provider/returnPath, unsafe return path falls back', async () => {
    const g = await signedIn(google());
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    const r = await createLinkIntent(db.prisma, actor, 'linkedin', '//evil.example');
    if (r.kind !== 'CREATED') throw new Error(r.kind);
    const row = await db.prisma.accountLinkIntent.findUniqueOrThrow({ where: { id: sha256Hex(r.token) } });
    expect(row).toMatchObject({ userId: g.userId, sessionId: g.sessionId, provider: 'linkedin', returnPath: '/settings/accounts', consumedAt: null });
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(10 * 60_000);
  });

  test('blocked-consent accounts cannot start a link', async () => {
    const g = await signedIn(google());
    await db.prisma.profileSettings.update({ where: { userId: g.userId }, data: { onboardingStatus: 'BLOCKED_CONSENT' } });
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    await expect(createLinkIntent(db.prisma, actor, 'linkedin', '/x')).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
  });
});

describe('OAuth callback handling (injected provider exchange)', () => {
  const ORIGIN = 'http://localhost:3000';
  const cbUrl = (provider: string, q: Record<string, string>) =>
    new URL(`${ORIGIN}/api/auth/callback/${provider}?${new URLSearchParams(q).toString()}`);
  const exchangeReturning = (claims: VerifiedClaims): CodeExchange & { calls: number } => {
    const f = Object.assign(async () => { f.calls++; return claims; }, { calls: 0 });
    return f;
  };

  test('normal sign-in while another session exists never links; the old session is invalidated', async () => {
    const g = await signedIn(google());
    const li = linkedin(); // brand-new LinkedIn identity with a different email
    const tx = sealTransaction({ provider: 'linkedin', intent: 'SIGN_IN', state: 'st', nonce: 'no', returnPath: '/dashboard' }, SECRET);
    const out = await handleOAuthCallback(db.prisma, {
      provider: 'linkedin', callbackUrl: cbUrl('linkedin', { code: 'c', state: 'st' }), txCookie: tx, sessionToken: g.sessionToken, secret: SECRET,
    }, exchangeReturning(li));
    expect(out.setSession).toBeDefined();
    const newActor = await resolveActor(db.prisma, out.setSession!.token);
    expect(newActor!.userId).not.toBe(g.userId); // a separate account, not a link
    expect(await n('Identity', '"userId" = $1', [g.userId])).toBe(1);
    expect(await resolveActor(db.prisma, g.sessionToken)).toBeNull();
    expect(out.redirectTo).toBe('/onboarding');
  });

  test('link callback finalizes with the same user and session', async () => {
    const g = await signedIn(google());
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    const intent = await createLinkIntent(db.prisma, actor, 'linkedin', '/credentials/c1');
    if (intent.kind !== 'CREATED') throw new Error(intent.kind);
    const tx = sealTransaction({ provider: 'linkedin', intent: 'LINK', state: 'st', nonce: 'no', linkToken: intent.token, returnPath: '/credentials/c1' }, SECRET);
    const li = linkedin();
    const out = await handleOAuthCallback(db.prisma, {
      provider: 'linkedin', callbackUrl: cbUrl('linkedin', { code: 'c', state: 'st' }), txCookie: tx, sessionToken: g.sessionToken, secret: SECRET,
    }, exchangeReturning(li));
    expect(out).toEqual({ redirectTo: '/credentials/c1?link=ok', clearTransactionCookie: true });
    expect((await resolveActor(db.prisma, g.sessionToken))?.userId).toBe(g.userId);
    expect(await n('Identity', '"userId" = $1', [g.userId])).toBe(2);

    // Replaying the same callback (same cookie) is rejected and changes nothing.
    const before = await snapshot();
    const replay = await handleOAuthCallback(db.prisma, {
      provider: 'linkedin', callbackUrl: cbUrl('linkedin', { code: 'c', state: 'st' }), txCookie: tx, sessionToken: g.sessionToken, secret: SECRET,
    }, exchangeReturning(li));
    expect(replay.redirectTo).toBe('/credentials/c1?link=LINK_EXPIRED');
    expect(replay.setSession).toBeUndefined();
    expect(await snapshot()).toEqual(before);
  });

  test('cancelled, missing/tampered state, wrong provider and failed exchange keep the session and mutate nothing', async () => {
    const g = await signedIn(google());
    const before = await snapshot();
    const ex = exchangeReturning(linkedin());
    const tx = sealTransaction({ provider: 'linkedin', intent: 'SIGN_IN', state: 'st', nonce: 'no', returnPath: '/dashboard' }, SECRET);
    const call = (provider: string, q: Record<string, string>, txCookie: string | undefined, exchange: CodeExchange = ex) =>
      handleOAuthCallback(db.prisma, { provider, callbackUrl: cbUrl(provider, q), txCookie, sessionToken: g.sessionToken, secret: SECRET }, exchange);

    expect((await call('linkedin', { error: 'user_cancelled_login', state: 'st' }, tx)).redirectTo).toBe('/sign-in?authError=OAUTH_CANCELLED');
    expect((await call('linkedin', { code: 'c', state: 'other' }, tx)).redirectTo).toBe('/sign-in?authError=OAUTH_STATE_INVALID');
    expect((await call('linkedin', { code: 'c', state: 'st' }, undefined)).redirectTo).toBe('/sign-in?authError=OAUTH_STATE_INVALID');
    expect((await call('linkedin', { code: 'c', state: 'st' }, tx.slice(0, -2) + 'AA')).redirectTo).toBe('/sign-in?authError=OAUTH_STATE_INVALID');
    expect((await call('google', { code: 'c', state: 'st' }, tx)).redirectTo).toBe('/sign-in?authError=OAUTH_STATE_INVALID');
    expect((await call('github', { code: 'c', state: 'st' }, tx)).redirectTo).toBe('/sign-in?authError=OAUTH_FAILED');
    const boom: CodeExchange = async () => { throw new Error('bad id token'); };
    expect((await call('linkedin', { code: 'c', state: 'st' }, tx, boom)).redirectTo).toBe('/sign-in?authError=OAUTH_FAILED');
    expect(ex.calls).toBe(0);
    expect(await snapshot()).toEqual(before);
    expect((await resolveActor(db.prisma, g.sessionToken))?.userId).toBe(g.userId);
  });

  test('cancelled link returns to the return path with an error and keeps everything', async () => {
    const g = await signedIn(google());
    const actor = (await resolveActor(db.prisma, g.sessionToken))!;
    const intent = await createLinkIntent(db.prisma, actor, 'linkedin', '/credentials/c2');
    if (intent.kind !== 'CREATED') throw new Error(intent.kind);
    const tx = sealTransaction({ provider: 'linkedin', intent: 'LINK', state: 'st', nonce: 'no', linkToken: intent.token, returnPath: '/credentials/c2' }, SECRET);
    const before = await snapshot();
    const out = await handleOAuthCallback(db.prisma, {
      provider: 'linkedin', callbackUrl: cbUrl('linkedin', { error: 'user_cancelled_authorize', state: 'st' }), txCookie: tx, sessionToken: g.sessionToken, secret: SECRET,
    }, exchangeReturning(linkedin()));
    expect(out.redirectTo).toBe('/credentials/c2?link=OAUTH_CANCELLED');
    expect(out.setSession).toBeUndefined();
    expect(await snapshot()).toEqual(before);
  });

  test('sign-in callback maps EMAIL_IN_USE and EMAIL_REQUIRED to recoverable sign-in errors', async () => {
    const g = google();
    await signedIn(g);
    const tx = sealTransaction({ provider: 'linkedin', intent: 'SIGN_IN', state: 'st', nonce: 'no', returnPath: '/dashboard' }, SECRET);
    const run = (c: VerifiedClaims) => handleOAuthCallback(db.prisma, {
      provider: 'linkedin', callbackUrl: cbUrl('linkedin', { code: 'c', state: 'st' }), txCookie: tx, sessionToken: null, secret: SECRET,
    }, exchangeReturning(c));
    expect((await run(linkedin({ email: g.email }))).redirectTo).toBe('/sign-in?authError=EMAIL_IN_USE');
    expect((await run(linkedin({ email: null, emailVerified: null }))).redirectTo).toBe('/sign-in?authError=EMAIL_REQUIRED');
  });
});
