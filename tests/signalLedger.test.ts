import test from 'node:test';
import assert from 'node:assert/strict';
import { replaySignal, auditSignals, SignalRecord, Candle } from '../src/audit/signalLedger';
import {
  validatePriceFilter,
  loadPriceFilter,
  savePriceFilter,
  applyPriceFilter,
  DEFAULT_PRICE_FILTER,
  PRICE_FILTER_STORAGE_KEY,
  KeyValueStore,
} from '../src/engine/priceFilter';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const H = 3_600_000;

const sig = (over: Partial<SignalRecord> = {}): SignalRecord => ({
  id: 's1',
  symbol: 'ABCUSDT',
  generatedAt: '2026-01-01T00:00:00Z',
  entryPriceUsd: 1,
  stopPct: 0.1,
  targetPct: 0.2,
  horizonHours: 4,
  decision: 'TAKEN',
  ...over,
});

const c = (t: number, high: number, low: number, close: number): Candle => ({ t, high, low, close });

test('target hit exits at target price', () => {
  const o = replaySignal(sig(), [c(T0, 1.05, 0.98, 1.04), c(T0 + H, 1.25, 1.0, 1.2)]);
  assert.equal(o.exitReason, 'TARGET');
  assert.ok(Math.abs((o.pnlPct as number) - 0.2) < 1e-12);
});

test('stop hit exits at stop price', () => {
  const o = replaySignal(sig(), [c(T0, 1.0, 0.85, 0.9)]);
  assert.equal(o.exitReason, 'STOP');
  assert.ok(Math.abs((o.pnlPct as number) + 0.1) < 1e-12);
});

test('candle touching both stop and target counts as stop (conservative)', () => {
  const o = replaySignal(sig(), [c(T0, 1.3, 0.8, 1.0)]);
  assert.equal(o.exitReason, 'STOP');
});

test('no look-ahead: candles before the signal time are ignored', () => {
  // The pre-signal candle would hit the target, but it must not count.
  const o = replaySignal(sig(), [c(T0 - H, 1.5, 0.9, 1.4), c(T0 + H, 1.0, 0.95, 0.99)]);
  assert.equal(o.exitReason, 'HORIZON');
  assert.equal(o.exitPriceUsd, 0.99);
});

test('candles at or beyond the horizon are excluded', () => {
  const o = replaySignal(sig({ horizonHours: 1 }), [c(T0, 1.0, 0.99, 1.0), c(T0 + H, 1.5, 0.9, 1.4)]);
  assert.equal(o.exitReason, 'HORIZON');
  assert.equal(o.exitPriceUsd, 1.0);
});

test('an unfinished trade is PENDING and is not scored', () => {
  // Horizon is 4h; "now" is 1h after the signal with no stop or target hit yet.
  const o = replaySignal(sig(), [c(T0, 1.05, 0.98, 1.04)], T0 + H);
  assert.equal(o.exitReason, 'PENDING');
  assert.equal(o.pnlPct, null);
  const { summary } = auditSignals([sig()], { ABCUSDT: [c(T0, 1.05, 0.98, 1.04)] }, T0 + H);
  assert.equal(summary.withData, 0);
  assert.equal(summary.all.count, 0);
});

test('no candle data yields NO_DATA, not zero PnL', () => {
  const o = replaySignal(sig(), []);
  assert.equal(o.exitReason, 'NO_DATA');
  assert.equal(o.pnlPct, null);
});

test('invalid signal parameters yield NO_DATA', () => {
  const o = replaySignal(sig({ entryPriceUsd: 0 }), [c(T0, 1, 1, 1)]);
  assert.equal(o.exitReason, 'NO_DATA');
});

test('audit separates taken from missed and excludes NO_DATA from statistics', () => {
  const signals: SignalRecord[] = [
    sig({ id: 'a', decision: 'TAKEN' }), // hits target +20%
    sig({ id: 'b', decision: 'SKIPPED_BY_USER', symbol: 'XYZUSDT' }), // hits stop -10%
    sig({ id: 'c', decision: 'FILTERED_OUT', symbol: 'NODATAUSDT' }), // no data
  ];
  const { summary } = auditSignals(signals, {
    ABCUSDT: [c(T0, 1.25, 0.99, 1.2)],
    XYZUSDT: [c(T0, 1.0, 0.85, 0.9)],
  });
  assert.equal(summary.totalSignals, 3);
  assert.equal(summary.withData, 2);
  assert.equal(summary.noData, 1);
  assert.equal(summary.taken.count, 1);
  assert.ok(Math.abs((summary.taken.sumPnlPct) - 0.2) < 1e-12);
  assert.equal(summary.missed.count, 1);
  assert.ok(Math.abs(summary.missed.sumPnlPct + 0.1) < 1e-12);
  assert.equal(summary.all.hitRate, 0.5);
});

test('validatePriceFilter rejects bad types and out-of-range bounds', () => {
  assert.equal(validatePriceFilter(null).ok, false);
  assert.equal(validatePriceFilter({ enabled: 'yes', maxPriceUsd: 1 }).ok, false);
  assert.equal(validatePriceFilter({ enabled: true, maxPriceUsd: NaN }).ok, false);
  assert.equal(validatePriceFilter({ enabled: true, maxPriceUsd: 0 }).ok, false);
  assert.equal(validatePriceFilter({ enabled: true, maxPriceUsd: 5000 }).ok, false);
  assert.equal(validatePriceFilter({ enabled: true, maxPriceUsd: 2 }).ok, true);
});

function memStore(initial?: string): KeyValueStore & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  if (initial !== undefined) data[PRICE_FILTER_STORAGE_KEY] = initial;
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

test('filter defaults to off when nothing is stored', () => {
  assert.deepEqual(loadPriceFilter(memStore()), DEFAULT_PRICE_FILTER);
});

test('corrupt or invalid stored settings fall back to defaults', () => {
  assert.deepEqual(loadPriceFilter(memStore('{not json')), DEFAULT_PRICE_FILTER);
  assert.deepEqual(loadPriceFilter(memStore('{"enabled":true,"maxPriceUsd":-3}')), DEFAULT_PRICE_FILTER);
});

test('save then load round-trips and invalid save writes nothing', () => {
  const store = memStore();
  assert.equal(savePriceFilter(store, { enabled: true, maxPriceUsd: 0.5 }).ok, true);
  assert.deepEqual(loadPriceFilter(store), { enabled: true, maxPriceUsd: 0.5 });
  const before = store.data[PRICE_FILTER_STORAGE_KEY];
  assert.equal(savePriceFilter(store, { enabled: true, maxPriceUsd: -1 }).ok, false);
  assert.equal(store.data[PRICE_FILTER_STORAGE_KEY], before);
});

test('filter off passes any valid price; invalid price always fails', () => {
  const off = { enabled: false, maxPriceUsd: 1 };
  assert.equal(applyPriceFilter(50, off).pass, true);
  assert.equal(applyPriceFilter(0, off).pass, false);
  assert.equal(applyPriceFilter(null, off).reason, 'INVALID_PRICE');
});

test('filter on enforces the user bound', () => {
  const on = { enabled: true, maxPriceUsd: 1 };
  assert.equal(applyPriceFilter(0.9, on).pass, true);
  assert.equal(applyPriceFilter(1.05, on).pass, false);
});
