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

/** Parses an optional positive integer input ('' → null). Returns undefined when invalid. */
export function parseOptionalPositiveInt(value: string): number | null | undefined {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d{1,9}$/.test(v)) return undefined;
  const n = Number(v);
  return n >= 1 ? n : undefined;
}
