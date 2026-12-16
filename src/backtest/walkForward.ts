/**
 * Walk-forward evaluation primitives. Train windows always precede their test windows, test windows
 * never overlap each other, and costs are applied before any metric is computed.
 *
 * This module provides the harness only. It does NOT establish that any strategy has an edge.
 */

export interface Split {
  train: [start: number, end: number]; // [start, end)
  test: [start: number, end: number];
}

export function walkForwardSplits(n: number, trainLen: number, testLen: number, stepLen: number): Split[] {
  const out: Split[] = [];
  if (trainLen < 1 || testLen < 1 || stepLen < 1) return out;
  for (let start = 0; start + trainLen + testLen <= n; start += stepLen) {
    out.push({
      train: [start, start + trainLen],
      test: [start + trainLen, start + trainLen + testLen],
    });
  }
  return out;
}

/** Subtracts a turnover-proportional cost from each period return. turnover ∈ [0, 2] per period. */
export function applyCosts(periodReturns: number[], turnover: number[], costRatePerUnitTurnover: number): number[] {
  if (periodReturns.length !== turnover.length) throw new Error('length mismatch');
  return periodReturns.map((r, i) => r - turnover[i] * costRatePerUnitTurnover);
}

export interface PerformanceMetrics {
  periods: number;
  totalReturn: number;
  maxDrawdown: number;
  annualizedVolatility: number | null;
  /** Sharpe with a zero risk-free rate, annualised. Null when volatility is zero or sample too small. */
  sharpe: number | null;
}

export function performanceMetrics(returns: number[], periodsPerYear: number): PerformanceMetrics {
  const n = returns.length;
  let equity = 1;
  let peak = 1;
  let maxDd = 0;
  for (const r of returns) {
    equity *= 1 + r;
    if (equity > peak) peak = equity;
    maxDd = Math.max(maxDd, (peak - equity) / peak);
  }
  let vol: number | null = null;
  let sharpe: number | null = null;
  if (n >= 2) {
    const mean = returns.reduce((a, b) => a + b, 0) / n;
    const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
    const sd = Math.sqrt(variance);
    vol = sd * Math.sqrt(periodsPerYear);
    if (sd > 0) sharpe = (mean / sd) * Math.sqrt(periodsPerYear);
  }
  return { periods: n, totalReturn: equity - 1, maxDrawdown: maxDd, annualizedVolatility: vol, sharpe };
}

/** Precision and recall of a discovery list against outcomes known only after the test window. */
export function discoveryPrecisionRecall(
  flagged: Set<string>,
  realizedWinners: Set<string>
): { precision: number | null; recall: number | null } {
  let tp = 0;
  for (const f of flagged) if (realizedWinners.has(f)) tp++;
  return {
    precision: flagged.size > 0 ? tp / flagged.size : null,
    recall: realizedWinners.size > 0 ? tp / realizedWinners.size : null,
  };
}
