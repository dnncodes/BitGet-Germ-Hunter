/**
 * Price-action analytics. Pure, deterministic, no look-ahead.
 *
 * Conventions:
 * - Arrays are oldest → newest. Output arrays have the same length as the input.
 * - Positions inside a warm-up window are `null`. Never fill them with zeros.
 * - Pivots are CONFIRMED only after `k` later bars exist, so a pivot is never used before it is knowable.
 */

export type Series = (number | null)[];

const finite = (v: number) => Number.isFinite(v);

/** Simple moving average; null until `period` values exist. */
export function sma(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (period < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** Exponential moving average, seeded with the SMA of the first `period` values. */
export function ema(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (period < 1 || values.length < period) return out;
  const alpha = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = alpha * values[i] + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}

/** Wilder RSI. Null for the first `period` changes. 100 when there are no losses, 50 when flat. */
export function rsi(closes: number[], period = 14): Series {
  const out: Series = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  const value = (g: number, l: number) => {
    if (g === 0 && l === 0) return 50;
    if (l === 0) return 100;
    return 100 - 100 / (1 + g / l);
  };
  out[period] = value(avgGain, avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = value(avgGain, avgLoss);
  }
  return out;
}

/** True range series; index 0 is null (no prior close). */
export function trueRange(highs: number[], lows: number[], closes: number[]): Series {
  const out: Series = new Array(highs.length).fill(null);
  for (let i = 1; i < highs.length; i++) {
    out[i] = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
  }
  return out;
}

/** Wilder ATR, seeded with the mean of the first `period` true ranges. */
export function atr(highs: number[], lows: number[], closes: number[], period = 14): Series {
  const tr = trueRange(highs, lows, closes);
  const out: Series = new Array(highs.length).fill(null);
  // TR is defined from index 1; first ATR needs `period` TRs: indices 1..period.
  if (highs.length <= period) return out;
  let prev = 0;
  for (let i = 1; i <= period; i++) prev += tr[i] as number;
  prev /= period;
  out[period] = prev;
  for (let i = period + 1; i < highs.length; i++) {
    prev = (prev * (period - 1) + (tr[i] as number)) / period;
    out[i] = prev;
  }
  return out;
}

export interface MacdResult {
  macd: Series;
  signal: Series;
  histogram: Series;
}

/** MACD(fast, slow, signal). The signal line is an EMA over the defined MACD values only. */
export function macd(closes: number[], fast = 12, slow = 26, signalPeriod = 9): MacdResult {
  const n = closes.length;
  const fastE = ema(closes, fast);
  const slowE = ema(closes, slow);
  const line: Series = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const f = fastE[i];
    const s = slowE[i];
    if (f !== null && s !== null) line[i] = f - s;
  }
  const firstIdx = line.findIndex((v) => v !== null);
  const signal: Series = new Array(n).fill(null);
  const histogram: Series = new Array(n).fill(null);
  if (firstIdx >= 0) {
    const defined = line.slice(firstIdx) as number[];
    const sig = ema(defined, signalPeriod);
    for (let j = 0; j < sig.length; j++) {
      const idx = firstIdx + j;
      signal[idx] = sig[j];
      if (sig[j] !== null && line[idx] !== null) histogram[idx] = (line[idx] as number) - (sig[j] as number);
    }
  }
  return { macd: line, signal, histogram };
}

/** Wilder ADX(period). Needs ~2·period bars before the first defined value. */
export function adx(highs: number[], lows: number[], closes: number[], period = 14): Series {
  const n = highs.length;
  const out: Series = new Array(n).fill(null);
  if (n <= 2 * period) return out;
  const tr = trueRange(highs, lows, closes);
  const plusDm: number[] = new Array(n).fill(0);
  const minusDm: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const up = highs[i] - highs[i - 1];
    const down = lows[i - 1] - lows[i];
    plusDm[i] = up > down && up > 0 ? up : 0;
    minusDm[i] = down > up && down > 0 ? down : 0;
  }
  let sTr = 0;
  let sPlus = 0;
  let sMinus = 0;
  for (let i = 1; i <= period; i++) {
    sTr += tr[i] as number;
    sPlus += plusDm[i];
    sMinus += minusDm[i];
  }
  const dx: number[] = new Array(n).fill(NaN);
  const dxAt = (t: number, p: number, m: number) => {
    if (t === 0) return NaN;
    const pdi = (100 * p) / t;
    const mdi = (100 * m) / t;
    const denom = pdi + mdi;
    return denom === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / denom;
  };
  dx[period] = dxAt(sTr, sPlus, sMinus);
  for (let i = period + 1; i < n; i++) {
    sTr = sTr - sTr / period + (tr[i] as number);
    sPlus = sPlus - sPlus / period + plusDm[i];
    sMinus = sMinus - sMinus / period + minusDm[i];
    dx[i] = dxAt(sTr, sPlus, sMinus);
  }
  // ADX: Wilder average of DX over `period` values starting at index `period`.
  let adxPrev = 0;
  for (let i = period; i < 2 * period; i++) adxPrev += dx[i];
  adxPrev /= period;
  out[2 * period - 1] = adxPrev;
  for (let i = 2 * period; i < n; i++) {
    adxPrev = (adxPrev * (period - 1) + dx[i]) / period;
    out[i] = adxPrev;
  }
  return out;
}

export interface Pivot {
  index: number;
  price: number;
  kind: 'HIGH' | 'LOW';
  /** Index of the bar at which this pivot became knowable (index + k). */
  confirmedAt: number;
}

/**
 * Fractal pivots: a high is a pivot when it is strictly greater than every high within k bars on each side;
 * symmetric for lows. A pivot is returned only once k bars after it exist (no look-ahead).
 */
export function swingPivots(highs: number[], lows: number[], k = 3): Pivot[] {
  const pivots: Pivot[] = [];
  const n = highs.length;
  for (let i = k; i < n - k; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (highs[j] >= highs[i]) isHigh = false;
      if (lows[j] <= lows[i]) isLow = false;
    }
    if (isHigh) pivots.push({ index: i, price: highs[i], kind: 'HIGH', confirmedAt: i + k });
    if (isLow) pivots.push({ index: i, price: lows[i], kind: 'LOW', confirmedAt: i + k });
  }
  return pivots.sort((a, b) => a.index - b.index || (a.kind < b.kind ? -1 : 1));
}

export type MarketStructure = 'UPTREND' | 'DOWNTREND' | 'RANGE' | 'INSUFFICIENT_PIVOTS';

/**
 * Structure label from the last two confirmed highs and lows as of `asOfIndex`.
 * UPTREND: higher high AND higher low. DOWNTREND: lower high AND lower low. Otherwise RANGE.
 */
export function marketStructure(pivots: Pivot[], asOfIndex: number): MarketStructure {
  const known = pivots.filter((p) => p.confirmedAt <= asOfIndex);
  const highs = known.filter((p) => p.kind === 'HIGH').slice(-2);
  const lows = known.filter((p) => p.kind === 'LOW').slice(-2);
  if (highs.length < 2 || lows.length < 2) return 'INSUFFICIENT_PIVOTS';
  const hh = highs[1].price > highs[0].price;
  const hl = lows[1].price > lows[0].price;
  const lh = highs[1].price < highs[0].price;
  const ll = lows[1].price < lows[0].price;
  if (hh && hl) return 'UPTREND';
  if (lh && ll) return 'DOWNTREND';
  return 'RANGE';
}

/**
 * Break of structure at bar `index`: close above the last confirmed swing high (bullish) or below the
 * last confirmed swing low (bearish), using only pivots confirmed on or before `index`.
 */
export function breakOfStructure(
  closes: number[],
  pivots: Pivot[],
  index: number
): 'BULLISH_BOS' | 'BEARISH_BOS' | 'NONE' {
  const known = pivots.filter((p) => p.confirmedAt <= index && p.index < index);
  const lastHigh = [...known].reverse().find((p) => p.kind === 'HIGH');
  const lastLow = [...known].reverse().find((p) => p.kind === 'LOW');
  const c = closes[index];
  if (lastHigh && c > lastHigh.price) return 'BULLISH_BOS';
  if (lastLow && c < lastLow.price) return 'BEARISH_BOS';
  return 'NONE';
}

/** Bollinger bandwidth = (upper − lower)/middle, with a rolling percentile of the latest value. */
export function bollingerBandwidth(
  closes: number[],
  period = 20,
  mult = 2,
  percentileWindow = 120
): { bandwidth: Series; percentile: number | null } {
  const mid = sma(closes, period);
  const bw: Series = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const m = mid[i] as number;
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) v += (closes[j] - m) ** 2;
    const sd = Math.sqrt(v / period);
    bw[i] = m > 0 ? (2 * mult * sd) / m : null;
  }
  const last = bw.length - 1;
  const current = bw[last];
  if (current === null || !finite(current)) return { bandwidth: bw, percentile: null };
  const window = bw
    .slice(Math.max(0, last - percentileWindow + 1))
    .filter((v): v is number => v !== null);
  if (window.length < percentileWindow) return { bandwidth: bw, percentile: null };
  const below = window.filter((v) => v <= current).length;
  return { bandwidth: bw, percentile: (100 * below) / window.length };
}

/** Annualised realised volatility from log returns. periodsPerYear: 365·24 for hourly crypto bars. */
export function realizedVolatility(closes: number[], periodsPerYear: number): number | null {
  if (closes.length < 3) return null;
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i] <= 0 || closes[i - 1] <= 0) return null;
    r.push(Math.log(closes[i] / closes[i - 1]));
  }
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  const variance = r.reduce((a, b) => a + (b - mean) ** 2, 0) / (r.length - 1);
  return Math.sqrt(variance * periodsPerYear);
}

/** Maximum peak-to-trough drawdown as a positive fraction (0.25 = 25%). */
export function maxDrawdown(closes: number[]): number | null {
  if (closes.length === 0) return null;
  let peak = closes[0];
  let worst = 0;
  for (const c of closes) {
    if (c > peak) peak = c;
    const dd = (peak - c) / peak;
    if (dd > worst) worst = dd;
  }
  return worst;
}

/** Relative strength of an asset vs a benchmark over the last `n` bars: (P_t/P_{t−n}) / (B_t/B_{t−n}). */
export function relativeStrength(asset: number[], bench: number[], n: number): number | null {
  const t = asset.length - 1;
  if (t - n < 0 || bench.length !== asset.length) return null;
  const a = asset[t] / asset[t - n];
  const b = bench[t] / bench[t - n];
  if (!finite(a) || !finite(b) || b === 0) return null;
  return a / b;
}
