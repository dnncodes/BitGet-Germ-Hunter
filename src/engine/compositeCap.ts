// src/engine/compositeCap.ts
// Pure composite-score completeness rule (audit P0-2). No runtime imports, so quantEngine
// and groundedNarrative can both use it without a circular dependency.
import type { GermSnapshot } from './scanTypes';

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/** Composite ceiling applied when a critical input is unverified (audit P0: no full score on missing data). */
export const INCOMPLETE_COMPOSITE_CAP = 49;

export interface CompletenessInput {
  status: GermSnapshot['status'];
  compositeScore: number;
  volatilityVerified: boolean;
  regressionVerified: boolean;
  goPlusVerified: boolean;
}

/**
 * Hard-caps a composite score when GoPlus, volatility or regression inputs are unverified,
 * and zeroes it for DISQUALIFIED tokens. Pure and deterministic.
 */
export function applyCompositeCompletenessCap(input: CompletenessInput): {
  compositeScore: number;
  capReason: string | null;
} {
  if (input.status === 'DISQUALIFIED') {
    return { compositeScore: 0, capReason: 'DISQUALIFIED_GATES' };
  }
  const base = clamp(Math.round(input.compositeScore), 0, 100);
  const reasons: string[] = [];
  if (!input.goPlusVerified) reasons.push('GOPLUS_UNVERIFIED');
  if (!input.volatilityVerified) reasons.push('VOLATILITY_UNVERIFIED');
  if (!input.regressionVerified) reasons.push('REGRESSION_UNVERIFIED');
  if (reasons.length === 0) return { compositeScore: base, capReason: null };
  return {
    compositeScore: Math.min(base, INCOMPLETE_COMPOSITE_CAP),
    capReason: `INCOMPLETE: ${reasons.join(', ')}`,
  };
}
