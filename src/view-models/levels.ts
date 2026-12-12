import type { LevelDTO, LevelUpdateInput } from '../contracts/index.ts';

/** Editable row in the admin levels editor (strings as typed by the admin). */
export interface LevelDraft {
  labelRo: string;
  labelEn: string;
  threshold: string;
  credentialMilestone: boolean;
}

export type LevelDraftError = 'empty' | 'firstThresholdZero' | 'thresholdsIncrease' | 'thresholdInvalid' | 'labelsRequired' | 'levelCount' | 'stepCostsIncrease';

export function toLevelDrafts(levels: LevelDTO[]): LevelDraft[] {
  return [...levels]
    .sort((a, b) => a.number - b.number)
    .map((l) => ({
      labelRo: l.labelRo, labelEn: l.labelEn, threshold: String(l.threshold), credentialMilestone: l.credentialMilestone,
    }));
}

/**
 * Client-side pre-check mirroring the contract (numbers 1..n, thresholds start at 0 and strictly
 * increase). The server validates again; this only gives faster, translated feedback.
 */
export function buildLevelUpdate(drafts: LevelDraft[]): { ok: true; input: LevelUpdateInput } | { ok: false; error: LevelDraftError } {
  if (drafts.length === 0) return { ok: false, error: 'empty' };
  if (drafts.length !== 100) return { ok: false, error: 'levelCount' };
  let previousCost = 0;
  const levels: LevelUpdateInput['levels'] = [];
  for (let i = 0; i < drafts.length; i++) {
    const d = drafts[i];
    const labelRo = d.labelRo.trim();
    const labelEn = d.labelEn.trim();
    if (!labelRo || !labelEn) return { ok: false, error: 'labelsRequired' };
    if (!/^\d{1,8}$/.test(d.threshold.trim())) return { ok: false, error: 'thresholdInvalid' };
    const threshold = Number(d.threshold.trim());
    if (threshold > 10_000_000) return { ok: false, error: 'thresholdInvalid' };
    if (i === 0 && threshold !== 0) return { ok: false, error: 'firstThresholdZero' };
    if (i > 0 && threshold <= levels[i - 1].threshold) return { ok: false, error: 'thresholdsIncrease' };
    if (i > 0) {
      const cost = threshold - levels[i - 1].threshold;
      if (cost <= previousCost) return { ok: false, error: 'stepCostsIncrease' };
      previousCost = cost;
    }
    levels.push({ number: i + 1, labelRo, labelEn, threshold, credentialMilestone: d.credentialMilestone });
  }
  return { ok: true, input: { levels } };
}

/**
 * Applies an admin's edit of level `index` from `previous` to the threshold now in drafts[index]:
 * later levels move by the same amount (their step costs are kept), then any later step that is no
 * longer more expensive than the one before is raised just enough (keeping its original margin over
 * the previous step, at least 1 point). Returns the new drafts and the 1-based numbers of the levels
 * that were changed besides the edited one. Invalid or unchanged input leaves drafts untouched.
 */
export function cascadeThresholdEdit(
  drafts: LevelDraft[], index: number, previous: string,
): { drafts: LevelDraft[]; adjusted: number[] } {
  const raw = drafts[index]?.threshold.trim() ?? '';
  if (!/^\d{1,8}$/.test(raw) || !/^\d{1,8}$/.test(previous.trim())) return { drafts, adjusted: [] };
  const delta = Number(raw) - Number(previous.trim());
  if (delta === 0 || index === 0) return { drafts, adjusted: [] };
  if (drafts.some((d, i) => i !== index && !/^\d{1,8}$/.test(d.threshold.trim()))) return { drafts, adjusted: [] };
  const original = drafts.map((d, i) => (i === index ? Number(previous.trim()) : Number(d.threshold.trim())));
  const origCost = (j: number) => original[j] - original[j - 1];
  const next = original.slice();
  next[index] = Number(raw);
  for (let j = index + 1; j < next.length; j++) {
    let cost = origCost(j); // keep the later step's cost (= move by the same amount)
    if (j >= 2) {
      const prevCost = next[j - 1] - next[j - 2];
      if (cost <= prevCost) cost = prevCost + Math.max(1, origCost(j) - origCost(j - 1));
    }
    next[j] = next[j - 1] + cost;
  }
  const adjusted: number[] = [];
  const out = drafts.map((d, i) => {
    if (i <= index) return d;
    if (next[i] !== original[i]) adjusted.push(i + 1);
    return next[i] === Number(d.threshold.trim()) ? d : { ...d, threshold: String(next[i]) };
  });
  return { drafts: out, adjusted };
}

/** Parses an optional positive integer input ('' → null). Returns undefined when invalid. */
export function parseOptionalPositiveInt(value: string): number | null | undefined {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d{1,9}$/.test(v)) return undefined;
  const n = Number(v);
  return n >= 1 ? n : undefined;
}
