// Fixtures below are obviously fictional and used only by these unit tests.
import { describe, expect, it } from 'vitest';
import type { CredentialDTO, HistoryItemDTO, LevelDTO, ProgressDTO } from '../../contracts/index.ts';
import {
  formatDate, formatDateOnly, formatDateTime, formatPoints, formatSignedPoints, pickLocalized, todayInBusinessZone,
} from '../format.ts';
import { toProgressView } from '../progress.ts';
import { historyRowKind, readCursor, sourceKey, toHistoryRows } from '../history.ts';
import { absoluteVerifyUrl, credentialReturnPath, sharingState } from '../credential.ts';
import { isDomainErrorCode, linkResult, signInErrorKey } from '../errors.ts';
import { buildLevelUpdate, cascadeThresholdEdit, parseOptionalPositiveInt, toLevelDrafts, type LevelDraft } from '../levels.ts';
import { safeReturnPath } from '../../contracts/index.ts';

const L1: LevelDTO = { number: 1, labelRo: 'Fictiv Unu', labelEn: 'Fictional One', threshold: 0, credentialMilestone: false };
const L2: LevelDTO = { number: 2, labelRo: 'Fictiv Doi', labelEn: 'Fictional Two', threshold: 100, credentialMilestone: true };

function progress(over: Partial<ProgressDTO>): ProgressDTO {
  return { balance: 60, currentLevel: L1, nextLevel: L2, pointsToNext: 40, percent: 60, ...over };
}

function item(over: Partial<HistoryItemDTO>): HistoryItemDTO {
  return {
    id: 'tx-fake-1', points: 40, reason: 'event.attendance', source: 'events', sourceId: 'fictional-event-1',
    createdAt: '2026-03-01T10:00:00.000Z', reversedByTransactionId: null, reversesTransactionId: null, ...over,
  };
}

describe('format', () => {
  it('formats signed points with a true minus sign', () => {
    expect(formatSignedPoints(40, 'en')).toBe('+40');
    expect(formatSignedPoints(-30, 'en')).toBe('−30');
    expect(formatSignedPoints(0, 'ro')).toBe('0');
  });
  it('keeps negative balances negative', () => {
    expect(formatPoints(-20, 'ro')).toBe('−20');
    expect(formatPoints(1500, 'en')).toBe('1,500');
  });
  it('formats date-only values without a time-zone shift', () => {
    expect(formatDateOnly('2026-01-01', 'en')).toBe('1 January 2026');
    expect(formatDateOnly('2026-01-01', 'ro')).toMatch(/1 ianuarie 2026/);
    expect(formatDateOnly('not-a-date', 'en')).toBe('');
  });
  it('formats timestamps in Europe/Bucharest', () => {
    // 22:30Z on 31 Dec is already 1 Jan in Bucharest (UTC+2).
    expect(formatDate('2026-12-31T22:30:00.000Z', 'en')).toBe('1 January 2027');
    expect(formatDateTime('2026-12-31T22:30:00.000Z', 'en')).toContain('00:30');
    expect(formatDate('garbage', 'en')).toBe('');
  });
  it('picks the localized label', () => {
    expect(pickLocalized(L2, 'label', 'ro')).toBe('Fictiv Doi');
    expect(pickLocalized(L2, 'label', 'en')).toBe('Fictional Two');
  });
  it('computes today in the business zone', () => {
    expect(todayInBusinessZone(new Date('2026-06-30T22:30:00.000Z'))).toBe('2026-07-01');
  });
});

describe('progress view', () => {
  it('maps progress toward the next level', () => {
    const v = toProgressView(progress({}), 'en');
    expect(v.percent).toBe(60);
    expect(v.next).toEqual({ number: 2, label: 'Fictional Two', threshold: '100', remaining: '40' });
    expect(v.currentLevelLabel).toBe('Fictional One');
    expect(v.balanceIsNegative).toBe(false);
  });
  it('shows negative balances honestly with an empty bar', () => {
    const v = toProgressView(progress({ balance: -30, percent: -30, pointsToNext: 130 }), 'en');
    expect(v.balance).toBe('−30');
    expect(v.balanceIsNegative).toBe(true);
    expect(v.percent).toBe(0);
    expect(v.currentLevelNumber).toBe(1);
  });
  it('clamps percent and handles the top level', () => {
    expect(toProgressView(progress({ percent: 140 }), 'en').percent).toBe(100);
    const top = toProgressView(progress({ balance: 300, currentLevel: L2, nextLevel: null, pointsToNext: 0, percent: 100 }), 'ro');
    expect(top.next).toBeNull();
    expect(top.percent).toBe(100);
  });
});

describe('history rows', () => {
  it('classifies awards, reversed awards and corrections', () => {
    expect(historyRowKind(item({}))).toBe('award');
    expect(historyRowKind(item({ reversedByTransactionId: 'tx-fake-2' }))).toBe('reversed');
    expect(historyRowKind(item({ id: 'tx-fake-2', points: -40, reversesTransactionId: 'tx-fake-1' }))).toBe('correction');
  });
  it('maps rows with signed points and known sources', () => {
    const rows = toHistoryRows([item({}), item({ id: 'x', points: -40, source: 'mystery', reversesTransactionId: 'tx-fake-1' })], 'en');
    expect(rows[0]).toMatchObject({ kind: 'award', points: '+40', sourceKey: 'events', isNegative: false });
    expect(rows[1]).toMatchObject({ kind: 'correction', points: '−40', sourceKey: 'other', isNegative: true });
    expect(sourceKey('games')).toBe('games');
  });
  it('accepts only bounded opaque cursors', () => {
    expect(readCursor(undefined)).toBeUndefined();
    expect(readCursor(['a', 'b'])).toBeUndefined();
    expect(readCursor('a b')).toBeUndefined();
    expect(readCursor('\u00e9')).toBeUndefined();
    expect(readCursor('x'.repeat(300))).toBeUndefined();
    expect(readCursor('eyJpZCI6ImZha2UifQ==')).toBe('eyJpZCI6ImZha2UifQ==');
    expect(readCursor('a+b/c')).toBe('a+b/c');
  });
});

describe('credential sharing state', () => {
  const base: Pick<CredentialDTO, 'ownerIsViewer' | 'ownerHasLinkedIn' | 'revoked'> = { ownerIsViewer: true, ownerHasLinkedIn: false, revoked: false };
  it('follows the plan §8 state machine', () => {
    expect(sharingState(base)).toBe('needs-linkedin');
    expect(sharingState({ ...base, ownerHasLinkedIn: true })).toBe('can-prepare');
    expect(sharingState({ ...base, ownerIsViewer: false, ownerHasLinkedIn: true })).toBe('viewer-not-owner');
    expect(sharingState({ ...base, revoked: true, ownerHasLinkedIn: true })).toBe('revoked');
  });
  it('builds a return path accepted by the contract', () => {
    const p = credentialReturnPath('cred_fake-123');
    expect(p).toBe('/credentials/cred_fake-123');
    expect(safeReturnPath.safeParse(p).success).toBe(true);
  });
  it('builds absolute verify URLs only from internal paths', () => {
    expect(absoluteVerifyUrl('/verify/AAAAAAAAAAAAAAAAAAAAAA', 'http://localhost:3000')).toBe('http://localhost:3000/verify/AAAAAAAAAAAAAAAAAAAAAA');
    expect(absoluteVerifyUrl('//evil.example/x', 'http://localhost:3000')).toBe('');
    expect(absoluteVerifyUrl('/verify/x', undefined)).toBe('/verify/x');
  });
});

describe('error mapping', () => {
  it('maps sign-in errors and never passes unknown values through', () => {
    expect(signInErrorKey({})).toBeNull();
    expect(signInErrorKey({ error: 'cancelled' })).toBe('cancelled');
    expect(signInErrorKey({ error: '<img src=x>' })).toBe('generic');
    expect(signInErrorKey({ error: ['stale_request', 'x'] })).toBe('stale_request');
  });
  it("maps worker B's authError codes, preferring them over error=", () => {
    expect(signInErrorKey({ authError: 'PROVIDER_NOT_CONFIGURED' })).toBe('provider_not_configured');
    expect(signInErrorKey({ authError: 'OAUTH_CANCELLED' })).toBe('cancelled');
    expect(signInErrorKey({ authError: 'OAUTH_STATE_INVALID' })).toBe('stale_request');
    expect(signInErrorKey({ authError: 'EMAIL_IN_USE' })).toBe('email_in_use_link_required');
    expect(signInErrorKey({ authError: 'EMAIL_REQUIRED' })).toBe('linkedin_email_missing');
    expect(signInErrorKey({ authError: 'TEMPORARY_FAILURE' })).toBe('temporary_failure');
    expect(signInErrorKey({ authError: 'SOMETHING_NEW', error: 'cancelled' })).toBe('generic');
  });
  it('maps link callback results', () => {
    expect(linkResult(undefined)).toBeNull();
    expect(linkResult('ok')).toEqual({ ok: true });
    expect(linkResult('IDENTITY_ALREADY_LINKED')).toEqual({ ok: false, key: 'identity_already_linked' });
    expect(linkResult('LINK_EXPIRED')).toEqual({ ok: false, key: 'expired' });
    expect(linkResult('<b>')).toEqual({ ok: false, key: 'failed' });
  });
  it('recognizes domain error codes', () => {
    expect(isDomainErrorCode('DAILY_CAP_EXCEEDED')).toBe(true);
    expect(isDomainErrorCode('NOPE')).toBe(false);
  });
});

describe('levels editor', () => {
  const levels = Array.from({ length: 100 }, (_, i) => ({
    number: i + 1, labelRo: `Nivel ${i + 1}`, labelEn: `Level ${i + 1}`,
    threshold: 100 * i + 25 * i * (i - 1) / 2, credentialMilestone: i === 1,
  }));
  it('round-trips the full 100-level progression in number order', () => {
    const r = buildLevelUpdate(toLevelDrafts([...levels].reverse()));
    expect(r).toEqual({ ok: true, input: { levels } });
  });
  it('rejects invalid full sets with specific errors', () => {
    const d = toLevelDrafts(levels);
    const changed = (index: number, patch: Partial<typeof d[number]>) => d.map((row, i) => i === index ? { ...row, ...patch } : row);
    expect(buildLevelUpdate([])).toEqual({ ok: false, error: 'empty' });
    expect(buildLevelUpdate(d.slice(0, 99))).toEqual({ ok: false, error: 'levelCount' });
    expect(buildLevelUpdate(changed(0, { threshold: '5' }))).toEqual({ ok: false, error: 'firstThresholdZero' });
    expect(buildLevelUpdate(changed(1, { threshold: '0' }))).toEqual({ ok: false, error: 'thresholdsIncrease' });
    expect(buildLevelUpdate(changed(1, { threshold: '1.5' }))).toEqual({ ok: false, error: 'thresholdInvalid' });
    expect(buildLevelUpdate(changed(0, { labelEn: '  ' }))).toEqual({ ok: false, error: 'labelsRequired' });
    expect(buildLevelUpdate(changed(2, { threshold: '200' }))).toEqual({ ok: false, error: 'stepCostsIncrease' });
  });
  it('parses optional positive integers', () => {
    expect(parseOptionalPositiveInt('')).toBeNull();
    expect(parseOptionalPositiveInt(' 50 ')).toBe(50);
    expect(parseOptionalPositiveInt('0')).toBeUndefined();
    expect(parseOptionalPositiveInt('-1')).toBeUndefined();
    expect(parseOptionalPositiveInt('abc')).toBeUndefined();
  });
});

describe('cascadeThresholdEdit (admin levels editor)', () => {
  // Default curve: step costs 100, 125, 150, … (thresholds 0, 100, 225, 375, 550, …).
  const curve = (n: number): LevelDraft[] => {
    const out: LevelDraft[] = [];
    let t = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) t += 100 + 25 * (i - 1);
      out.push({ labelRo: `N${i + 1}`, labelEn: `L${i + 1}`, threshold: String(t), credentialMilestone: false });
    }
    return out;
  };
  const edit = (drafts: LevelDraft[], index: number, value: number) => {
    const previous = drafts[index].threshold;
    const typed = drafts.map((d, i) => (i === index ? { ...d, threshold: String(value) } : d));
    return cascadeThresholdEdit(typed, index, previous);
  };

  it.each([3, 8, 50, 98])('a large raise of level index %i still produces a savable 100-level set', (index: number) => {
    const base = curve(100);
    const raised = Number(base[index].threshold) + 1000;
    const { drafts, adjusted } = edit(base, index, raised);
    expect(drafts[index].threshold).toBe(String(raised));
    expect(drafts.slice(0, index)).toEqual(base.slice(0, index)); // earlier levels untouched
    expect(adjusted[0]).toBe(index + 2);
    expect(buildLevelUpdate(drafts).ok).toBe(true);
  });

  it('a small raise moves later levels by the same amount (their step costs kept)', () => {
    const base = curve(100);
    const { drafts } = edit(base, 8, 1510); // level 9: 1500 → 1510
    expect(drafts[9].threshold).toBe('1810');
    expect(drafts[99].threshold).toBe(String(Number(base[99].threshold) + 10));
    expect(buildLevelUpdate(drafts).ok).toBe(true);
  });

  it('lowering below the previous step cost is left for validation to refuse', () => {
    const { drafts } = edit(curve(100), 8, 1300); // step 9 would cost 75 < step 8 (250)
    expect(buildLevelUpdate(drafts)).toEqual({ ok: false, error: 'stepCostsIncrease' });
  });

  it('no change, level 1, or invalid input leaves drafts untouched', () => {
    const base = curve(100);
    expect(edit(base, 5, Number(base[5].threshold)).adjusted).toEqual([]);
    expect(cascadeThresholdEdit(base, 0, '0').adjusted).toEqual([]);
    const typed = base.map((d, i) => (i === 5 ? { ...d, threshold: 'abc' } : d));
    expect(cascadeThresholdEdit(typed, 5, base[5].threshold).drafts).toBe(typed);
  });
});
