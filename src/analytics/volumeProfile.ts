/**
 * Volume-profile, VWAP and volume-anomaly analytics. Pure and deterministic.
 *
 * Institutional-activity note: none of these functions identifies an institution.
 * Block prints, VWAP-style execution and volume anomalies are HYPOTHESES about
 * activity. Attribution requires independent evidence, which this module never assumes.
 */

export interface Bar {
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ProfileBin {
  low: number;
  high: number;
  volume: number;
}

export interface VolumeProfile {
  bins: ProfileBin[];
  totalVolume: number;
  /** Point of control: midpoint of the highest-volume bin. */
  poc: number;
  valueArea: { low: number; high: number; volumeShare: number };
  /** High-volume nodes: local maxima at or above 1.5× the median bin volume. */
  highVolumeNodes: number[];
  /** Low-volume nodes: local minima at or below 0.4× the median bin volume. */
  lowVolumeNodes: number[];
}

/**
 * Builds a volume profile. Each bar's volume is spread across the bins it overlaps,
 * proportionally to the overlap width (a bar with zero range puts all volume in one bin).
 */
export function buildVolumeProfile(bars: Bar[], binCount = 60, valueAreaShare = 0.7): VolumeProfile | null {
  if (bars.length === 0 || binCount < 2) return null;
  const lo = Math.min(...bars.map((b) => b.low));
  const hi = Math.max(...bars.map((b) => b.high));
  if (!(hi > lo)) return null;
  const width = (hi - lo) / binCount;
  const bins: ProfileBin[] = Array.from({ length: binCount }, (_, i) => ({
    low: lo + i * width,
    high: lo + (i + 1) * width,
    volume: 0,
  }));

  let totalVolume = 0;
  for (const bar of bars) {
    if (!(bar.volume > 0)) continue;
    totalVolume += bar.volume;
    if (bar.high === bar.low) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((bar.low - lo) / width)));
      bins[idx].volume += bar.volume;
      continue;
    }
    const span = bar.high - bar.low;
    const first = Math.max(0, Math.floor((bar.low - lo) / width));
    const last = Math.min(binCount - 1, Math.floor((bar.high - lo) / width));
    for (let b = first; b <= last; b++) {
      const overlap = Math.min(bar.high, bins[b].high) - Math.max(bar.low, bins[b].low);
      if (overlap > 0) bins[b].volume += (bar.volume * overlap) / span;
    }
  }
  if (totalVolume <= 0) return null;

  let pocIdx = 0;
  for (let i = 1; i < binCount; i++) if (bins[i].volume > bins[pocIdx].volume) pocIdx = i;

  // Value area: grow from the POC toward the larger neighbour until the target share is reached.
  const target = valueAreaShare * totalVolume;
  let vaLo = pocIdx;
  let vaHi = pocIdx;
  let acc = bins[pocIdx].volume;
  while (acc < target && (vaLo > 0 || vaHi < binCount - 1)) {
    const up = vaHi < binCount - 1 ? bins[vaHi + 1].volume : -1;
    const down = vaLo > 0 ? bins[vaLo - 1].volume : -1;
    if (up >= down) {
      vaHi += 1;
      acc += bins[vaHi].volume;
    } else {
      vaLo -= 1;
      acc += bins[vaLo].volume;
    }
  }

  const volumes = bins.map((b) => b.volume);
  const sorted = [...volumes].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const highVolumeNodes: number[] = [];
  const lowVolumeNodes: number[] = [];
  // With a zero median (sparse profile) the ratio tests are meaningless: report no nodes.
  for (let i = 0; i < (median > 0 ? binCount : 0); i++) {
    const v = volumes[i];
    const left = i > 0 ? volumes[i - 1] : Number.NEGATIVE_INFINITY;
    const right = i < binCount - 1 ? volumes[i + 1] : Number.NEGATIVE_INFINITY;
    const mid = (bins[i].low + bins[i].high) / 2;
    if (v >= 1.5 * median && v >= left && v >= right) highVolumeNodes.push(mid);
    const leftMin = i > 0 ? volumes[i - 1] : Number.POSITIVE_INFINITY;
    const rightMin = i < binCount - 1 ? volumes[i + 1] : Number.POSITIVE_INFINITY;
    if (v <= 0.4 * median && v <= leftMin && v <= rightMin) lowVolumeNodes.push(mid);
  }

  return {
    bins,
    totalVolume,
    poc: (bins[pocIdx].low + bins[pocIdx].high) / 2,
    valueArea: {
      low: bins[vaLo].low,
      high: bins[vaHi].high,
      volumeShare: acc / totalVolume,
    },
    highVolumeNodes,
    lowVolumeNodes,
  };
}

/** Anchored VWAP from `anchorIndex` (inclusive) to the last bar, with volume-weighted ±1σ and ±2σ bands. */
export function anchoredVwap(
  bars: Bar[],
  anchorIndex: number
): { vwap: number; upper1: number; lower1: number; upper2: number; lower2: number } | null {
  if (anchorIndex < 0 || anchorIndex >= bars.length) return null;
  let pv = 0;
  let v = 0;
  for (let i = anchorIndex; i < bars.length; i++) {
    const typ = (bars[i].high + bars[i].low + bars[i].close) / 3;
    pv += typ * bars[i].volume;
    v += bars[i].volume;
  }
  if (!(v > 0)) return null;
  const vwap = pv / v;
  let varSum = 0;
  for (let i = anchorIndex; i < bars.length; i++) {
    const typ = (bars[i].high + bars[i].low + bars[i].close) / 3;
    varSum += bars[i].volume * (typ - vwap) ** 2;
  }
  const sigma = Math.sqrt(varSum / v);
  return {
    vwap,
    upper1: vwap + sigma,
    lower1: vwap - sigma,
    upper2: vwap + 2 * sigma,
    lower2: vwap - 2 * sigma,
  };
}

/**
 * Volume z-score of the latest bar against the PRIOR `lookback` bars only.
 * Excluding the current bar from its own baseline prevents look-ahead.
 */
export function volumeZScore(volumes: number[], lookback = 30): number | null {
  const n = volumes.length;
  if (n < lookback + 1) return null;
  const window = volumes.slice(n - 1 - lookback, n - 1);
  const mean = window.reduce((a, b) => a + b, 0) / lookback;
  const sd = Math.sqrt(window.reduce((a, b) => a + (b - mean) ** 2, 0) / (lookback - 1));
  if (!(sd > 0)) return null;
  return (volumes[n - 1] - mean) / sd;
}

export interface Trade {
  price: number;
  size: number;
  side: 'buy' | 'sell';
}

/** Cumulative signed volume (taker buys minus taker sells). Requires trade-side data. */
export function cumulativeDelta(trades: Trade[]): number {
  return trades.reduce((acc, t) => acc + (t.side === 'buy' ? t.size : -t.size), 0);
}

/**
 * Block prints: trades whose notional is at least `multiple` times the median trade notional
 * and at least `minNotionalUsd`. A HYPOTHESIS flag, not evidence of an institution.
 */
export function blockPrints(
  trades: Trade[],
  multiple = 50,
  minNotionalUsd = 10_000
): { count: number; shareOfVolume: number } | null {
  if (trades.length === 0) return null;
  const notionals = trades.map((t) => t.price * t.size).sort((a, b) => a - b);
  const median = notionals[Math.floor(notionals.length / 2)];
  const threshold = Math.max(multiple * median, minNotionalUsd);
  const total = notionals.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  const blocks = trades.filter((t) => t.price * t.size >= threshold);
  const blockVolume = blocks.reduce((a, t) => a + t.price * t.size, 0);
  return { count: blocks.length, shareOfVolume: blockVolume / total };
}
