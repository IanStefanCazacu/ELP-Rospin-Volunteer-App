import { test } from 'vitest';
import assert from 'node:assert/strict';
import { defaultLevelThresholds, levelFor, progressFor, validateLevels, validateProductionLevels, type LevelSnapshot } from '../levels.ts';
import { badgesToIssue, parseBadgeRule, type BadgeDefinition, type EligibleActivity } from '../badges.ts';
import { isWellFormedPublicId, milestonesToIssue, newPublicId } from '../credentials.ts';
import { DomainError } from '../../../contracts/index.ts';

const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { if (e instanceof DomainError) return e.code; throw e; }
  return 'OK';
};

// Seed demo from plan §10: levels 1/2/3 at 0/100/250, credential at level 2.
const LEVELS: LevelSnapshot[] = [
  { id: 'L1', number: 1, labelRo: 'Cadet', labelEn: 'Cadet', threshold: 0, credentialMilestone: false },
  { id: 'L2', number: 2, labelRo: 'Explorator', labelEn: 'Explorer', threshold: 100, credentialMilestone: true },
  { id: 'L3', number: 3, labelRo: 'Navigator', labelEn: 'Navigator', threshold: 250, credentialMilestone: false },
];

test('plan §10: 40 + 30 + 30 reaches level 2 with exactly one credential milestone', () => {
  let balance = 0;
  const issued = new Set<string>();
  const issuedPerStep: number[] = [];
  for (const points of [40, 30, 30]) {
    balance += points;
    const due = milestonesToIssue(balance, LEVELS, issued);
    due.forEach((d) => issued.add(d.milestoneLevelId));
    issuedPerStep.push(due.length);
  }
  assert.equal(balance, 100);
  assert.equal(levelFor(balance, LEVELS).number, 2);
  assert.deepEqual(issuedPerStep, [0, 0, 1]);
});

test('levels floor at 1 for negative balances; progress is 0 below the threshold', () => {
  assert.equal(levelFor(-50, LEVELS).number, 1);
  const p = progressFor(-50, LEVELS);
  assert.equal(p.percent, 0);
  assert.equal(p.pointsToNext, 150);
  assert.equal(progressFor(0, LEVELS).percent, 0);
  assert.equal(progressFor(99, LEVELS).percent, 99);
  assert.equal(progressFor(175, LEVELS).percent, 50);
  const top = progressFor(10_000, LEVELS);
  assert.equal(top.current.number, 3);
  assert.equal(top.next, null);
  assert.equal(top.percent, 100);
  assert.equal(top.pointsToNext, 0);
});

test('level set validation', () => {
  assert.equal(validateLevels(LEVELS).length, 3);
  assert.equal(code(() => validateLevels([])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([{ ...LEVELS[0], threshold: 10 }])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([LEVELS[0], { ...LEVELS[1], threshold: 0 }])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([LEVELS[0], { ...LEVELS[1], number: 3 }])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([LEVELS[0], { ...LEVELS[1], labelEn: ' ' }])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([LEVELS[0], { ...LEVELS[1], id: 'L1' }])), 'VALIDATION_FAILED');
  assert.equal(code(() => validateLevels([LEVELS[0], { ...LEVELS[1], threshold: 99.5 }])), 'VALIDATION_FAILED');
});

test('production progression covers levels 1 to 100 and increases every transition cost', () => {
  const thresholds = defaultLevelThresholds();
  const levels = thresholds.map((threshold, index) => ({ ...LEVELS[0], id: `L${index + 1}`, number: index + 1, threshold }));
  assert.equal(validateProductionLevels(levels).length, 100);
  assert.deepEqual(thresholds.slice(0, 4), [0, 100, 225, 375]);
  assert.equal(thresholds[99], 131175);
  assert.equal(levelFor(131175, levels).number, 100);
  assert.equal(progressFor(999999, levels).next, null);
  assert.equal(code(() => validateProductionLevels(LEVELS)), 'VALIDATION_FAILED');
  // Strictly increasing totals alone are insufficient: each marginal cost must increase too.
  const flatCosts = levels.map((level, index) => ({ ...level, threshold: index * 100 }));
  assert.equal(code(() => validateProductionLevels(flatCosts)), 'VALIDATION_FAILED');
  const descendingCost = levels.map((level) => ({ ...level }));
  descendingCost[2].threshold = 190;
  assert.equal(code(() => validateProductionLevels(descendingCost)), 'VALIDATION_FAILED');
});

test('a single large award issues every jumped milestone, in order, once', () => {
  const levels = LEVELS.map((l) => ({ ...l, credentialMilestone: l.number >= 2 }));
  const due = milestonesToIssue(300, levels, new Set());
  assert.deepEqual(due.map((d) => d.issuedLevelNumber), [2, 3]);
  assert.deepEqual(milestonesToIssue(300, levels, new Set(['L2', 'L3'])), []);
});

test('issuance snapshot freezes level facts and issuer', () => {
  const [snap] = milestonesToIssue(100, LEVELS, new Set());
  assert.deepEqual(snap, {
    milestoneLevelId: 'L2', issuedLevelNumber: 2, issuedLevelLabelRo: 'Explorator', issuedLevelLabelEn: 'Explorer',
    issuedThreshold: 100, issuer: 'ROSPIN',
  });
  // later threshold edit does not change an already-built snapshot object
  LEVELS[1].labelEn = 'Renamed';
  assert.equal(snap.issuedLevelLabelEn, 'Explorer');
  LEVELS[1].labelEn = 'Explorer';
});

// ---------- badges ----------

const BADGES: BadgeDefinition[] = [
  { id: 'b-first-event', code: 'first_event', rule: parseBadgeRule('FIRST_ACTIVITY', { source: 'events' }) },
  { id: 'b-three-courses', code: 'three_courses', rule: parseBadgeRule('DISTINCT_ACTIVITIES', { source: 'courses', count: 3 }) },
];
const act = (source: string, sourceId: string, reversed = false): EligibleActivity => ({ source, sourceId, reversed });

test('first-event badge', () => {
  assert.deepEqual(badgesToIssue(BADGES, [act('courses', 'c1')], new Set()).map((b) => b.code), []);
  assert.deepEqual(badgesToIssue(BADGES, [act('events', 'e1')], new Set()).map((b) => b.code), ['first_event']);
  assert.deepEqual(badgesToIssue(BADGES, [act('events', 'e1')], new Set(['b-first-event'])), []);
});

test('three distinct, non-reversed course completions', () => {
  const ids = (acts: EligibleActivity[]) => badgesToIssue(BADGES, acts, new Set()).map((b) => b.code);
  assert.deepEqual(ids([act('courses', 'c1'), act('courses', 'c2'), act('courses', 'c1')]), []);
  assert.deepEqual(ids([act('courses', 'c1'), act('courses', 'c2'), act('courses', 'c3', true)]), []);
  assert.deepEqual(ids([act('courses', 'c1'), act('courses', 'c2'), act('courses', 'c3')]), ['three_courses']);
  // an activity from another source does not count towards the course badge
  assert.deepEqual(ids([act('courses', 'c1'), act('events', 'c2'), act('courses', 'c3')]), ['first_event']);
});

test('badge rule parsing rejects unknown types and bad parameters', () => {
  assert.equal(code(() => parseBadgeRule('STREAK', { source: 'events' })), 'VALIDATION_FAILED');
  assert.equal(code(() => parseBadgeRule('FIRST_ACTIVITY', { source: 'nope' })), 'VALIDATION_FAILED');
  assert.equal(code(() => parseBadgeRule('FIRST_ACTIVITY', null)), 'VALIDATION_FAILED');
  assert.equal(code(() => parseBadgeRule('DISTINCT_ACTIVITIES', { source: 'courses', count: 0 })), 'VALIDATION_FAILED');
  assert.equal(code(() => parseBadgeRule('DISTINCT_ACTIVITIES', { source: 'courses', count: '3' })), 'VALIDATION_FAILED');
});

// ---------- public IDs ----------

test('public IDs carry 128 random bits and are URL-safe', () => {
  const ids = new Set(Array.from({ length: 2000 }, newPublicId));
  assert.equal(ids.size, 2000);
  for (const id of ids) assert.ok(isWellFormedPublicId(id), id);
  assert.equal(Buffer.from([...ids][0], 'base64url').length, 16);
  for (const bad of ['', 'short', '../../etc/passwd', 'a'.repeat(23), 'a'.repeat(21) + '=', 42, null]) {
    assert.equal(isWellFormedPublicId(bad), false, String(bad));
  }
});
