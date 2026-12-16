import test from 'node:test';
import assert from 'node:assert/strict';
import {
  snapshotToSignal,
  recordSnapshots,
  loadSignals,
  SIGNAL_STORAGE_KEY,
  MAX_STORED_SIGNALS,
  KeyValueStore,
  SnapshotLike,
  REFERENCE_PARAMS,
} from '../src/audit/signalRecorder';

const snap = (over: Partial<SnapshotLike> = {}): SnapshotLike => ({
  id: 'run1_tok1',
  symbol: 'ABC',
  fetchedAt: '2026-01-01T00:00:00Z',
  priceUsd: 0.5,
  status: 'QUALIFIED',
  ...over,
});

function mem(initial?: string): KeyValueStore & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  if (initial !== undefined) data[SIGNAL_STORAGE_KEY] = initial;
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

test('only QUALIFIED snapshots become signals, with reference parameters', () => {
  assert.equal(snapshotToSignal(snap({ status: 'WATCH' })), null);
  assert.equal(snapshotToSignal(snap({ status: 'DISQUALIFIED' })), null);
  const s = snapshotToSignal(snap());
  assert.ok(s);
  assert.equal(s.stopPct, REFERENCE_PARAMS.stopPct);
  assert.equal(s.targetPct, REFERENCE_PARAMS.targetPct);
  // Paper trading is automatic by default, so each qualified signal is taken as a paper trade.
  assert.equal(s.decision, 'TAKEN');
});

test('invalid price or time yields no signal', () => {
  assert.equal(snapshotToSignal(snap({ priceUsd: 0 })), null);
  assert.equal(snapshotToSignal(snap({ fetchedAt: 'not-a-date' })), null);
});

test('existing ids are never overwritten by later scans', () => {
  const store = mem();
  recordSnapshots(store, [snap({ priceUsd: 0.5 })]);
  recordSnapshots(store, [snap({ priceUsd: 9.9 })]);
  const stored = loadSignals(store);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].entryPriceUsd, 0.5);
});

test('recording is idempotent and returns merged history', () => {
  const store = mem();
  const a = recordSnapshots(store, [snap({ id: 'a' }), snap({ id: 'b' })]);
  assert.equal(a.length, 2);
  const b = recordSnapshots(store, [snap({ id: 'a' })]);
  assert.equal(b.length, 2);
});

test('history is capped, dropping the oldest entries', () => {
  const store = mem();
  const many = Array.from({ length: MAX_STORED_SIGNALS + 5 }, (_, i) => snap({ id: `id${i}` }));
  recordSnapshots(store, many);
  const stored = loadSignals(store);
  assert.equal(stored.length, MAX_STORED_SIGNALS);
  assert.equal(stored[0].id, 'id5');
});

test('an id evicted by the cap is never recorded again', () => {
  const store = mem();
  const many = Array.from({ length: MAX_STORED_SIGNALS + 5 }, (_, i) => snap({ id: `id${i}` }));
  recordSnapshots(store, many);
  // id0 has been evicted from the visible history but must stay remembered.
  const after = recordSnapshots(store, [snap({ id: 'id0' })]);
  assert.equal(after.some((s) => s.id === 'id0'), false);
  assert.equal(loadSignals(store).length, MAX_STORED_SIGNALS);
});

test('accept callback filters what gets recorded, and rejected ids are not remembered as recorded', () => {
  const store = mem();
  const out = recordSnapshots(store, [snap({ id: 'cheap', priceUsd: 0.5 }), snap({ id: 'dear', priceUsd: 5 })], (s) => s.priceUsd <= 1);
  assert.deepEqual(out.map((s) => s.id), ['cheap']);
});

test('malformed stored data is dropped without failing the history', () => {
  assert.deepEqual(loadSignals(mem('not json')), []);
  assert.deepEqual(loadSignals(mem('{"a":1}')), []);
  const store = mem(JSON.stringify([{ id: 'x' }, 'junk']));
  assert.deepEqual(loadSignals(store), []);
});
