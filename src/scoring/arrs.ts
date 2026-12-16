// scoring/arrs.ts
//
// Rating helper for the ARRS score. The former `computeARRS` (which expected a
// normalised −100..100 smart-money value and was never called in production)
// was removed: the single ARRS implementation is src/scoring/quantMetrics.ts.

/** Interpret an ARRS score. Only call with a COMPLETE score. */
export function arrsRating(score: number): 'low' | 'medium' | 'high' {
  if (score >= 70) return 'high';
  if (score >= 50) return 'medium';
  return 'low';
}
