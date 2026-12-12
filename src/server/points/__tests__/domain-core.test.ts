import { test } from 'vitest';
import assert from 'node:assert/strict';
import { awardKey, reversalKey, payloadDifferences, validateAwardArgs } from '../keys.ts';
import { businessDayBounds, localDateOf } from '../business-day.ts';
import { checkDailyCap, checkRuleForAward, validateRuleUpdate, type PointRuleSnapshot } from '../rules.ts';
import { DomainError } from '../../../contracts/index.ts';

const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { if (e instanceof DomainError) return e.code; throw e; }
  return 'OK';
};

// ---------- keys & payloads ----------

test('canonical keys follow <source>:<id>:<user> and reject separators', () => {
  // brief example: event:42:user_7 — source "events" maps to the frozen singular prefix
  assert.equal(awardKey('events', '42', 'user_7'), 'event:42:user_7');
  assert.equal(awardKey('courses', 'orbits-101', 'u'), 'course:orbits-101:u');
  assert.equal(reversalKey('tx_9', 'user_7'), 'reversal:tx_9:user_7');
  assert.equal(code(() => awardKey('events', 'a:b', 'usr_1')), 'VALIDATION_FAILED');
  assert.equal(code(() => awardKey('event' as never, 'x', 'usr_1')), 'VALIDATION_FAILED');
  assert.equal(code(() => awardKey('toString' as never, 'x', 'usr_1')), 'VALIDATION_FAILED');
  assert.equal(code(() => awardKey('events', '', 'usr_1')), 'VALIDATION_FAILED');
});

test('payload comparison reports every changed field and nothing for identical replays', () => {
  const p = { userId: 'u', points: 40, reason: 'event.checkin', source: 'events', sourceId: 'e1' };
  assert.deepEqual(payloadDifferences(p, { ...p }), []);
  assert.deepEqual(payloadDifferences(p, { ...p, points: 41, sourceId: 'e2' }), ['points', 'sourceId']);
  assert.deepEqual(payloadDifferences(p, { ...p, userId: 'v' }), ['userId']);
  assert.deepEqual(payloadDifferences(p, { ...p, reason: 'event.checkin ' }), ['reason']);
});

test('award argument validation', () => {
  const ok = { userId: 'u1', points: 40, reason: 'event.checkin', source: 'events', sourceId: 'e1', idempotencyKey: 'event:e1:u1' };
  assert.equal(code(() => validateAwardArgs(ok)), 'OK');
  for (const bad of [
    { points: 0 }, { points: 1.5 }, { points: -40 }, { points: 10_001 }, { points: Number.NaN },
    { reason: '   ' }, { reason: 'x'.repeat(501) }, { reason: 'points.reversal' }, { source: 'event' }, { source: 'unknown' },
    { idempotencyKey: '' }, { userId: '' }, { sourceId: 'has space' },
  ]) {
    assert.equal(code(() => validateAwardArgs({ ...ok, ...bad } as never)), 'VALIDATION_FAILED', JSON.stringify(bad));
  }
  // the reversal path: negative amount, original source/sourceId, the reversal reason
  const rev = { ...ok, points: -40, reason: 'points.reversal', idempotencyKey: 'reversal:tx1:u1' };
  assert.equal(code(() => validateAwardArgs(rev, { allowNegative: true })), 'OK');
  assert.equal(code(() => validateAwardArgs({ ...rev, reason: 'event.checkin' }, { allowNegative: true })), 'VALIDATION_FAILED');
  assert.equal(code(() => validateAwardArgs(rev)), 'VALIDATION_FAILED');
});

// ---------- business day (Europe/Bucharest) ----------

const iso = (d: Date) => d.toISOString();

test('ordinary winter and summer days', () => {
  // EET (UTC+2)
  let b = businessDayBounds(new Date('2026-01-15T12:00:00Z'));
  assert.equal(iso(b.start), '2026-01-14T22:00:00.000Z');
  assert.equal(iso(b.end), '2026-01-15T22:00:00.000Z');
  // EEST (UTC+3)
  b = businessDayBounds(new Date('2026-07-15T12:00:00Z'));
  assert.equal(iso(b.start), '2026-07-14T21:00:00.000Z');
  assert.equal(iso(b.end), '2026-07-15T21:00:00.000Z');
});

test('UTC evening already belongs to the next Bucharest day', () => {
  const instant = new Date('2026-01-15T22:30:00Z'); // 00:30 local on the 16th
  assert.deepEqual(localDateOf(instant), { year: 2026, month: 1, day: 16 });
  assert.equal(iso(businessDayBounds(instant).start), '2026-01-15T22:00:00.000Z');
  // one millisecond before local midnight is still the 15th
  assert.deepEqual(localDateOf(new Date('2026-01-15T21:59:59.999Z')), { year: 2026, month: 1, day: 15 });
});

test('DST spring-forward day lasts 23 hours, fall-back day 25 hours', () => {
  const spring = businessDayBounds(new Date('2026-03-29T10:00:00Z'));
  assert.equal(iso(spring.start), '2026-03-28T22:00:00.000Z');
  assert.equal(iso(spring.end), '2026-03-29T21:00:00.000Z');
  assert.equal(spring.end.getTime() - spring.start.getTime(), 23 * 3600_000);

  const fall = businessDayBounds(new Date('2026-10-25T10:00:00Z'));
  assert.equal(iso(fall.start), '2026-10-24T21:00:00.000Z');
  assert.equal(iso(fall.end), '2026-10-25T22:00:00.000Z');
  assert.equal(fall.end.getTime() - fall.start.getTime(), 25 * 3600_000);
});

test('every instant falls inside its own window, across a whole year', () => {
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 37 * 60_000 + 13_000) {
    const now = new Date(t);
    const { start, end } = businessDayBounds(now);
    assert.ok(start <= now && now < end, `instant ${now.toISOString()} outside [${iso(start)}, ${iso(end)})`);
    const hours = (end.getTime() - start.getTime()) / 3600_000;
    assert.ok(hours === 23 || hours === 24 || hours === 25);
  }
});

test('invalid instant is rejected', () => {
  assert.equal(code(() => businessDayBounds(new Date('nope'))), 'VALIDATION_FAILED');
});

// ---------- rules & caps ----------

const rule: PointRuleSnapshot = { id: 'r1', code: 'event.checkin', source: 'events', points: 40, enabled: true, dailyCap: null, version: 3 };

test('rule check: disabled, stale version and stale amount', () => {
  assert.equal(code(() => checkRuleForAward(rule, 40, 3)), 'OK');
  assert.equal(code(() => checkRuleForAward({ ...rule, enabled: false }, 40, 3)), 'VALIDATION_FAILED');
  assert.equal(code(() => checkRuleForAward(rule, 40, 2)), 'RULE_CHANGED');
  assert.equal(code(() => checkRuleForAward(rule, 30, 3)), 'RULE_CHANGED');
});

test('variable rules cannot bypass their trusted service through the fixed award primitive', () => {
  const hourly = { ...rule, pricingMode: 'HOURLY' as const };
  assert.equal(code(() => checkRuleForAward(hourly, 40, 3)), 'VALIDATION_FAILED');
  assert.equal(code(() => checkRuleForAward(hourly, 120, 3, 'HOURLY')), 'OK');
  assert.equal(code(() => checkRuleForAward(hourly, 120, 2, 'HOURLY')), 'RULE_CHANGED');
  assert.equal(code(() => checkRuleForAward(hourly, 120, 3, 'MANUAL')), 'VALIDATION_FAILED');
  assert.equal(code(() => checkRuleForAward(rule, 120, 3, 'MANUAL')), 'VALIDATION_FAILED');
  assert.equal(code(() => checkRuleForAward({ ...hourly, enabled: false }, 120, 3, 'HOURLY')), 'VALIDATION_FAILED');
});

test('daily cap: whole award or nothing, null means uncapped', () => {
  assert.equal(code(() => checkDailyCap(rule, 1_000_000, 40)), 'OK');
  const capped = { ...rule, dailyCap: 100 };
  assert.equal(code(() => checkDailyCap(capped, 60, 40)), 'OK');
  assert.equal(code(() => checkDailyCap(capped, 61, 40)), 'DAILY_CAP_EXCEEDED');
  assert.equal(code(() => checkDailyCap(capped, 100, 1)), 'DAILY_CAP_EXCEEDED');
});

test('rule update validation bumps the version', () => {
  assert.equal(validateRuleUpdate(rule, { points: 50 }).version, 4);
  assert.equal(validateRuleUpdate(rule, { dailyCap: 80 }).dailyCap, 80);
  for (const bad of [{ points: 0 }, { points: -5 }, { points: 2.5 }, { dailyCap: 0 }, { dailyCap: -1 }]) {
    assert.equal(code(() => validateRuleUpdate(rule, bad)), 'VALIDATION_FAILED', JSON.stringify(bad));
  }
});
