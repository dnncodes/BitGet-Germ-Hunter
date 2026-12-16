/**
 * OHLCV candle normalisation: validation, de-duplication, ordering and gap detection.
 *
 * Input rows are the Bitget candle array form [ts, open, high, low, close, baseVolume, quoteVolume, ...].
 * This row order is the documented v2 form as used in the repo's server code; treat it as UNVERIFIED
 * against a live response until a recorded fixture is captured.
 */

export interface Candle {
  /** Bar open time, UTC milliseconds. */
  openTimeMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
  baseVolume: number;
  quoteVolume: number;
}

export interface CandleReport {
  candles: Candle[];
  duplicatesDropped: number;
  invalidRows: number;
  /** Missing bar intervals: [fromOpenMs, toOpenMs] where bars are absent. */
  gaps: [number, number][];
}

function parseRow(row: unknown): Candle | null {
  if (!Array.isArray(row) || row.length < 7) return null;
  const nums = row.slice(0, 7).map((v) => Number(v));
  if (nums.some((v) => !Number.isFinite(v))) return null;
  const [ts, open, high, low, close, baseVolume, quoteVolume] = nums;
  if (!Number.isInteger(ts) || ts <= 0) return null;
  // OHLC invariants: high is the maximum, low the minimum, all prices positive, volumes non-negative.
  if (open <= 0 || close <= 0 || low <= 0) return null;
  if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
  if (baseVolume < 0 || quoteVolume < 0) return null;
  return { openTimeMs: ts, open, high, low, close, baseVolume, quoteVolume };
}

/**
 * Normalises candle rows for one interval.
 * - Rows failing validation are counted, not used.
 * - Duplicate open times keep the LAST occurrence (later snapshots supersede earlier ones).
 * - Output is strictly ascending by open time.
 * - Gaps are reported where consecutive bars are more than one interval apart.
 */
export function normalizeCandles(rows: unknown[], intervalMs: number): CandleReport {
  let invalidRows = 0;
  let duplicatesDropped = 0;
  const byTime = new Map<number, Candle>();
  for (const row of rows) {
    const c = parseRow(row);
    if (!c) {
      invalidRows++;
      continue;
    }
    if (byTime.has(c.openTimeMs)) duplicatesDropped++;
    byTime.set(c.openTimeMs, c);
  }
  const candles = [...byTime.values()].sort((a, b) => a.openTimeMs - b.openTimeMs);
  const gaps: [number, number][] = [];
  for (let i = 1; i < candles.length; i++) {
    const delta = candles[i].openTimeMs - candles[i - 1].openTimeMs;
    if (delta > intervalMs) gaps.push([candles[i - 1].openTimeMs, candles[i].openTimeMs]);
  }
  return { candles, duplicatesDropped, invalidRows, gaps };
}

/** Aligns an open time to its interval boundary in UTC (avoids local-timezone drift). */
export function alignToInterval(tsMs: number, intervalMs: number): number {
  return Math.floor(tsMs / intervalMs) * intervalMs;
}
