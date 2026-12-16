import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchCandlesForSignal, loadCandlesForSignals, FetchFn } from '../src/audit/candleClient';
import { SignalRecord } from '../src/audit/signalLedger';

const base = (over: Partial<SignalRecord> = {}): SignalRecord => ({
  id: 's1',
  symbol: 'ABC',
  generatedAt: '2026-01-01T00:00:00Z',
  entryPriceUsd: 1,
  stopPct: 0.1,
  targetPct: 0.2,
  horizonHours: 24,
  decision: 'TAKEN',
  candleRefs: { pool: { chain: 'base', address: '0x' + 'a'.repeat(40) }, bitgetSymbol: 'ABCUSDT' },
  ...over,
});

const bar = { t: 1, high: 1.1, low: 0.9, close: 1.0 };

/** Fake fetch that records URLs and answers per source. */
function fakeFetch(answers: Record<string, unknown>): { fn: FetchFn; urls: string[] } {
  const urls: string[] = [];
  const fn: FetchFn = async (url) => {
    urls.push(url);
    const key = url.includes('source=pool') ? 'pool' : 'bitget';
    const body = answers[key];
    if (body === 'HTTP_ERROR') return { ok: false, json: async () => ({}) };
    if (body === 'THROW') throw new Error('network');
    return { ok: true, json: async () => body };
  };
  return { fn, urls };
}

test('pool candles are used first and Bitget is not called when the pool has data', async () => {
  const { fn, urls } = fakeFetch({ pool: { success: true, bars: [bar] } });
  const bars = await fetchCandlesForSignal(base(), fn);
  assert.deepEqual(bars, [bar]);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /source=pool/);
});

test('falls back to Bitget when the pool errors', async () => {
  const { fn, urls } = fakeFetch({ pool: 'HTTP_ERROR', bitget: { success: true, bars: [bar] } });
  const bars = await fetchCandlesForSignal(base(), fn);
  assert.deepEqual(bars, [bar]);
  assert.equal(urls.length, 2);
  assert.match(urls[1], /source=bitget/);
});

test('no data from either source yields null, never zero bars', async () => {
  const { fn } = fakeFetch({ pool: 'THROW', bitget: { success: true, bars: [] } });
  assert.equal(await fetchCandlesForSignal(base(), fn), null);
});

test('a signal without candle references makes no request', async () => {
  const { fn, urls } = fakeFetch({});
  assert.equal(await fetchCandlesForSignal(base({ candleRefs: undefined }), fn), null);
  assert.equal(urls.length, 0);
});

test('rows that are not candles are dropped', async () => {
  const { fn } = fakeFetch({ pool: { success: true, bars: [bar, { t: 'x' }, null] } });
  assert.deepEqual(await fetchCandlesForSignal(base(), fn), [bar]);
});

test('loadCandlesForSignals keys results by signal id and omits signals without data', async () => {
  const { fn } = fakeFetch({ pool: { success: true, bars: [bar] } });
  const out = await loadCandlesForSignals(
    [base({ id: 'a' }), base({ id: 'b', candleRefs: undefined })],
    fn,
  );
  assert.deepEqual(Object.keys(out), ['a']);
});
