import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adx,
  atr,
  bollingerBandwidth,
  breakOfStructure,
  ema,
  macd,
  marketStructure,
  maxDrawdown,
  Pivot,
  relativeStrength,
  rsi,
  sma,
  swingPivots,
} from '../src/analytics/priceAction';
import {
  anchoredVwap,
  blockPrints,
  buildVolumeProfile,
  cumulativeDelta,
  volumeZScore,
} from '../src/analytics/volumeProfile';
import {
  amihudIlliquidity,
  ammBuyCost,
  buyCapacityUsd,
  buyFill,
  bookImbalance,
  depthWithin,
  herfindahl,
  OrderBook,
  spreadBps,
  topKShare,
  unlockOverhang,
} from '../src/analytics/liquidity';

const close = (a: number | null, b: number, eps = 1e-9) => {
  assert.notEqual(a, null, 'expected a value, got null');
  assert.ok(Math.abs((a as number) - b) <= eps, `expected ${b}, got ${a}`);
};

// ---------------- price action ----------------

test('SMA warm-up: null until period values exist', () => {
  assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
});

test('EMA is seeded with the SMA of the first period values', () => {
  const e = ema([1, 2, 3], 2); // alpha = 2/3, seed = 1.5 at index 1
  assert.equal(e[0], null);
  close(e[1], 1.5);
  close(e[2], (2 / 3) * 3 + (1 / 3) * 1.5); // 2.5
});

test('RSI: monotonic up → 100, monotonic down → 0, warm-up null', () => {
  const up = Array.from({ length: 20 }, (_, i) => 1 + i);
  const down = [...up].reverse();
  const r = rsi(up, 14);
  assert.equal(r[13], null);
  close(r[14], 100);
  close(r[19], 100);
  close(rsi(down, 14)[19], 0);
});

test('ATR: constant 2-point true range gives ATR 2 after warm-up', () => {
  const n = 20;
  const lows = Array.from({ length: n }, () => 100);
  const highs = lows.map((l) => l + 2);
  const closes = lows.map((l) => l + 1);
  const a = atr(highs, lows, closes, 14);
  assert.equal(a[13], null);
  close(a[14], 2);
  close(a[19], 2);
});

test('MACD of a constant series is zero, and warm-up is respected', () => {
  const m = macd(new Array(60).fill(50));
  assert.equal(m.macd[24], null);
  close(m.macd[59], 0);
  close(m.signal[59], 0);
  close(m.histogram[59], 0);
});

test('ADX is null during warm-up and bounded 0–100 when defined', () => {
  const n = 80;
  const closes = Array.from({ length: n }, (_, i) => 100 + i);
  const highs = closes.map((c) => c + 1);
  const lows = closes.map((c) => c - 1);
  const a = adx(highs, lows, closes, 14);
  assert.equal(a[26], null);
  const last = a[n - 1] as number;
  assert.ok(last >= 0 && last <= 100);
  assert.ok(last > 50, 'a clean uptrend should register high trend strength');
});

test('swing pivots are confirmed only k bars later (no look-ahead)', () => {
  const highs = [1, 2, 3, 4, 5, 10, 5, 4, 3, 2, 1];
  const lows = highs.map((h) => h - 1);
  const pivots = swingPivots(highs, lows, 2);
  const peak = pivots.find((p) => p.kind === 'HIGH' && p.index === 5);
  assert.ok(peak, 'peak at index 5 must be found');
  assert.equal(peak!.confirmedAt, 7);
  assert.ok(pivots.every((p) => p.confirmedAt >= p.index + 2));
});

test('market structure: higher highs and higher lows → UPTREND using confirmed pivots only', () => {
  const pivots: Pivot[] = [
    { index: 2, price: 10, kind: 'HIGH', confirmedAt: 4 },
    { index: 3, price: 5, kind: 'LOW', confirmedAt: 5 },
    { index: 6, price: 12, kind: 'HIGH', confirmedAt: 8 },
    { index: 7, price: 6, kind: 'LOW', confirmedAt: 9 },
  ];
  assert.equal(marketStructure(pivots, 7), 'INSUFFICIENT_PIVOTS'); // second high not yet confirmed
  assert.equal(marketStructure(pivots, 9), 'UPTREND');
});

test('break of structure uses only pivots confirmed on or before the bar', () => {
  const pivots: Pivot[] = [{ index: 2, price: 10, kind: 'HIGH', confirmedAt: 4 }];
  const closes = [9, 9, 9, 9, 9, 9, 11];
  assert.equal(breakOfStructure(closes, pivots, 3), 'NONE'); // high not yet confirmed at bar 3
  assert.equal(breakOfStructure(closes, pivots, 6), 'BULLISH_BOS');
});

test('bollinger bandwidth percentile is null until the window is full', () => {
  const closes = Array.from({ length: 50 }, (_, i) => 100 + Math.sin(i));
  assert.equal(bollingerBandwidth(closes, 20, 2, 120).percentile, null);
});

test('max drawdown and relative strength', () => {
  close(maxDrawdown([100, 120, 90, 130]), 0.25); // 120 → 90
  close(relativeStrength([100, 110], [100, 100], 1), 1.1);
  assert.equal(relativeStrength([100, 110], [100, 100], 5), null);
});

// ---------------- volume profile & VWAP ----------------

test('volume profile: POC and value area from two known bars', () => {
  const bars = [
    { high: 11, low: 10, close: 10.5, volume: 100 },
    { high: 12, low: 11, close: 11.5, volume: 300 },
  ];
  const p = buildVolumeProfile(bars, 2, 0.7);
  assert.ok(p);
  close(p!.totalVolume, 400);
  close(p!.poc, 11.5);
  close(p!.valueArea.low, 11);
  close(p!.valueArea.high, 12);
  close(p!.valueArea.volumeShare, 0.75);
});

test('anchored VWAP and sigma bands from two known bars', () => {
  const bars = [
    { high: 10, low: 10, close: 10, volume: 1 },
    { high: 12, low: 12, close: 12, volume: 3 },
  ];
  const v = anchoredVwap(bars, 0);
  assert.ok(v);
  close(v!.vwap, 11.5);
  const sigma = Math.sqrt(0.75);
  close(v!.upper1, 11.5 + sigma, 1e-9);
  close(v!.lower2, 11.5 - 2 * sigma, 1e-9);
});

test('volume z-score excludes the current bar from its baseline', () => {
  const z = volumeZScore([8, 12, 8, 12, 20], 4);
  assert.ok(z !== null);
  close(z, 10 / Math.sqrt(16 / 3), 1e-9);
  assert.equal(volumeZScore([10, 10, 10, 10, 20], 4), null, 'zero baseline variance → null');
});

test('block prints: a single outsized trade is flagged as a hypothesis-level share', () => {
  const trades = [
    ...Array.from({ length: 9 }, () => ({ price: 1, size: 100, side: 'buy' as const })),
    { price: 1, size: 10_000, side: 'buy' as const },
  ];
  const b = blockPrints(trades, 50, 10_000);
  assert.ok(b);
  assert.equal(b!.count, 1);
  close(b!.shareOfVolume, 10_000 / 10_900, 1e-9);
  close(cumulativeDelta(trades), 10_900);
});

// ---------------- liquidity & supply ----------------

const book: OrderBook = {
  bids: [
    [99, 10],
    [98, 10],
  ],
  asks: [
    [101, 10],
    [102, 10],
  ],
};

test('mid, spread (bps), depth and imbalance', () => {
  close(spreadBps(book), 200);
  const d = depthWithin(book, 0.015);
  assert.ok(d);
  close(d!.bidUsd, 990);
  close(d!.askUsd, 1010);
  close(bookImbalance(book, 0.015), -0.01);
});

test('buy fill: partial level and full book', () => {
  const f1 = buyFill(book, 1010);
  assert.ok(f1);
  close(f1!.avgPrice, 101);
  close(f1!.slippage, 0.01);
  const f2 = buyFill(book, 2030);
  assert.ok(f2);
  close(f2!.avgPrice, 101.5);
  assert.equal(buyFill(book, 3000), null, 'cannot fully fill → null, never a partial presented as complete');
});

test('2% capacity: largest buy with slippage ≤ limit', () => {
  const cap = buyCapacityUsd(book, 0.01);
  assert.ok(cap !== null);
  assert.ok(Math.abs((cap as number) - 1010) < 0.05, `capacity ${cap} should be about 1010`);
  const f = buyFill(book, cap as number);
  assert.ok(f && f.slippage <= 0.01 + 1e-9);
});

test('constant-product pool: buying 10 of 1000 base from 1000/100000 reserves', () => {
  const r = ammBuyCost(1000, 100_000, 10, 0);
  assert.ok(r);
  close(r!.quoteCost, (100_000 * 10) / 990, 1e-9);
  close(r!.priceImpact, 10 / 990, 1e-9);
  assert.equal(ammBuyCost(1000, 100_000, 1000, 0), null, 'cannot buy the whole reserve');
});

test('fee grosses up pool cost by 1/(1 − fee)', () => {
  const a = ammBuyCost(1000, 100_000, 10, 0)!;
  const b = ammBuyCost(1000, 100_000, 10, 0.003)!;
  close(b.quoteCost, a.quoteCost / 0.997, 1e-9);
});

test('Amihud illiquidity, Herfindahl, top-k share', () => {
  close(amihudIlliquidity([0.01, -0.02], [1000, 2000]), 0.00001, 1e-12);
  close(herfindahl([0.5, 0.5]), 0.5);
  close(topKShare([50, 30, 20], 2), 0.8);
  assert.equal(topKShare([], 2), null);
});

test('unlock overhang: 10 of 100 circulating at $2, 40/day volume', () => {
  const u = unlockOverhang({
    unlockAmount: 10,
    circulatingSupply: 100,
    priceUsd: 2,
    marketCapUsd: 200,
    fdvUsd: 400,
    avgDailyVolumeUsd: 40,
  });
  assert.ok(u);
  close(u!.supplyShare, 0.1);
  close(u!.fdvOverhang as number, 1);
  close(u!.daysToAbsorb as number, 0.5);
});
