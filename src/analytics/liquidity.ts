/**
 * Supply and liquidity analytics (CEX order books, constant-product AMM pools, token supply).
 * Pure and deterministic. Every function returns null rather than a guess when inputs are insufficient.
 */

export type Level = [price: number, qty: number];

export interface OrderBook {
  /** Best bid first (descending price). */
  bids: Level[];
  /** Best ask first (ascending price). */
  asks: Level[];
}

const valid = (l: Level) => Number.isFinite(l[0]) && Number.isFinite(l[1]) && l[0] > 0 && l[1] > 0;

export function midPrice(book: OrderBook): number | null {
  const bid = book.bids.find(valid);
  const ask = book.asks.find(valid);
  if (!bid || !ask) return null;
  return (bid[0] + ask[0]) / 2;
}

/** Quoted spread in basis points: (ask − bid)/mid × 10,000. */
export function spreadBps(book: OrderBook): number | null {
  const bid = book.bids.find(valid);
  const ask = book.asks.find(valid);
  const mid = midPrice(book);
  if (!bid || !ask || mid === null || mid <= 0 || ask[0] < bid[0]) return null;
  return ((ask[0] - bid[0]) / mid) * 10_000;
}

/** Quote-currency depth within ±pct of mid, split by side. */
export function depthWithin(book: OrderBook, pct: number): { bidUsd: number; askUsd: number } | null {
  const mid = midPrice(book);
  if (mid === null) return null;
  const bidFloor = mid * (1 - pct);
  const askCeil = mid * (1 + pct);
  let bidUsd = 0;
  let askUsd = 0;
  for (const l of book.bids) if (valid(l) && l[0] >= bidFloor) bidUsd += l[0] * l[1];
  for (const l of book.asks) if (valid(l) && l[0] <= askCeil) askUsd += l[0] * l[1];
  return { bidUsd, askUsd };
}

/** Book imbalance in [−1, 1]: (bid − ask)/(bid + ask) over the ±pct band. +1 = all bids. */
export function bookImbalance(book: OrderBook, pct = 0.01): number | null {
  const d = depthWithin(book, pct);
  if (!d || d.bidUsd + d.askUsd <= 0) return null;
  return (d.bidUsd - d.askUsd) / (d.bidUsd + d.askUsd);
}

/**
 * Average fill price and slippage for a market BUY of `notionalUsd`, walking the ask side.
 * Returns null if the book cannot absorb the full notional (never a partial fill presented as complete).
 */
export function buyFill(book: OrderBook, notionalUsd: number): { avgPrice: number; slippage: number } | null {
  const mid = midPrice(book);
  if (mid === null || !(notionalUsd > 0)) return null;
  let remaining = notionalUsd;
  let qty = 0;
  for (const l of book.asks) {
    if (!valid(l)) continue;
    const levelUsd = l[0] * l[1];
    const take = Math.min(remaining, levelUsd);
    qty += take / l[0];
    remaining -= take;
    if (remaining <= 1e-9) break;
  }
  if (remaining > 1e-9) return null;
  const avgPrice = notionalUsd / qty;
  return { avgPrice, slippage: avgPrice / mid - 1 };
}

/**
 * Capacity: the largest market-buy notional whose slippage stays ≤ maxSlippage (e.g. 0.02 = 2%).
 * Slippage rises monotonically with size, so a bisection on notional is exact to `tolerance`.
 */
export function buyCapacityUsd(book: OrderBook, maxSlippage: number, tolerance = 0.01): number | null {
  const mid = midPrice(book);
  if (mid === null || !(maxSlippage > 0)) return null;
  const totalAskUsd = book.asks.filter(valid).reduce((a, l) => a + l[0] * l[1], 0);
  if (!(totalAskUsd > 0)) return 0;
  let lo = 0;
  let hi = totalAskUsd;
  const full = buyFill(book, hi);
  const EPS = 1e-12; // float tolerance at the limit boundary
  if (full && full.slippage <= maxSlippage + EPS) return hi; // whole visible book is within tolerance
  // hi (full book) exceeds tolerance or cannot be filled; search below it.
  hi = full ? hi : totalAskUsd * 0.999999;
  while (hi - lo > tolerance) {
    const mid2 = (lo + hi) / 2;
    const f = buyFill(book, mid2);
    if (f && f.slippage <= maxSlippage + EPS) lo = mid2;
    else hi = mid2;
  }
  return lo;
}

/**
 * Constant-product (x·y = k) pool: buying `baseOut` base units from reserves (baseReserve x, quoteReserve y).
 * Pre-fee quote cost = y·Δ/(x − Δ). Input-side fee `feeRate` grosses the cost up by 1/(1 − fee).
 * Returns the quote cost and the price impact versus the pre-trade spot price y/x.
 * Concentrated-liquidity pools are NOT modelled here: their depth needs tick-level data.
 */
export function ammBuyCost(
  baseReserve: number,
  quoteReserve: number,
  baseOut: number,
  feeRate: number
): { quoteCost: number; priceImpact: number; avgPrice: number } | null {
  if (!(baseReserve > 0 && quoteReserve > 0 && baseOut > 0 && baseOut < baseReserve)) return null;
  if (!(feeRate >= 0 && feeRate < 1)) return null;
  const preFee = (quoteReserve * baseOut) / (baseReserve - baseOut);
  const quoteCost = preFee / (1 - feeRate);
  const spot = quoteReserve / baseReserve;
  const avgPrice = quoteCost / baseOut;
  return { quoteCost, avgPrice, priceImpact: avgPrice / spot - 1 };
}

/** Amihud illiquidity: mean of |return| / USD volume over the sample. Higher = less liquid. */
export function amihudIlliquidity(returns: number[], volumeUsd: number[]): number | null {
  if (returns.length !== volumeUsd.length || returns.length === 0) return null;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < returns.length; i++) {
    if (volumeUsd[i] > 0 && Number.isFinite(returns[i])) {
      sum += Math.abs(returns[i]) / volumeUsd[i];
      n++;
    }
  }
  return n > 0 ? sum / n : null;
}

/** Herfindahl index of shares that sum to ~1. 1 = one holder; 1/N = perfectly spread across N. */
export function herfindahl(shares: number[]): number | null {
  if (shares.length === 0) return null;
  const total = shares.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  return shares.reduce((a, s) => a + (s / total) ** 2, 0);
}

/** Share held by the largest `k` holders (0–1). Inputs are balances, not percentages. */
export function topKShare(balances: number[], k: number): number | null {
  const total = balances.reduce((a, b) => a + b, 0);
  if (!(total > 0) || k < 1) return null;
  const top = [...balances].sort((a, b) => b - a).slice(0, k).reduce((a, b) => a + b, 0);
  return top / total;
}

export interface UnlockOverhang {
  /** Unlocked amount in the window as a share of circulating supply (0–1). */
  supplyShare: number;
  /** FDV overhang: (FDV − MarketCap)/MarketCap. */
  fdvOverhang: number | null;
  /** Days of average USD volume needed to absorb the unlocked value. */
  daysToAbsorb: number | null;
}

export function unlockOverhang(input: {
  unlockAmount: number;
  circulatingSupply: number;
  priceUsd: number;
  marketCapUsd: number;
  fdvUsd: number;
  avgDailyVolumeUsd: number;
}): UnlockOverhang | null {
  const { unlockAmount, circulatingSupply, priceUsd, marketCapUsd, fdvUsd, avgDailyVolumeUsd } = input;
  if (!(circulatingSupply > 0) || unlockAmount < 0) return null;
  const supplyShare = unlockAmount / circulatingSupply;
  const fdvOverhang = marketCapUsd > 0 && fdvUsd >= 0 ? (fdvUsd - marketCapUsd) / marketCapUsd : null;
  const unlockUsd = unlockAmount * priceUsd;
  const daysToAbsorb = avgDailyVolumeUsd > 0 ? unlockUsd / avgDailyVolumeUsd : null;
  return { supplyShare, fdvOverhang, daysToAbsorb };
}
