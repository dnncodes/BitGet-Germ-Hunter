import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchBitgetCandles, fetchPoolCandles } from '../src/server/candleService';

// These tests cover input validation only. Every rejection returns before any outbound request,
// so the suite stays offline and deterministic.

test('bitget rejects symbols outside the USDT spot shape', async () => {
  for (const bad of ['BTC', 'btcusdt', 'BTCUSDT/../x', 'BTC-USDT', '', 'A'.repeat(30) + 'USDT']) {
    const r = await fetchBitgetCandles(bad, '1h', 10);
    assert.equal(r.ok, false, `should reject ${bad}`);
  }
});

test('bitget rejects granularities outside the allowlist', async () => {
  const r = await fetchBitgetCandles('BTCUSDT', '1m', 10);
  assert.deepEqual(r, { ok: false, reason: 'INVALID_GRANULARITY' });
});

test('pool fetch rejects chains outside the allowlist', async () => {
  const r = await fetchPoolCandles('evilchain', '0x' + 'a'.repeat(40), 10);
  assert.deepEqual(r, { ok: false, reason: 'CHAIN_NOT_ALLOWED' });
});

test('pool fetch rejects malformed EVM and Solana addresses', async () => {
  assert.deepEqual(await fetchPoolCandles('base', '0x1234', 10), { ok: false, reason: 'INVALID_POOL_ADDRESS' });
  assert.deepEqual(await fetchPoolCandles('base', 'https://evil.example/x', 10), {
    ok: false,
    reason: 'INVALID_POOL_ADDRESS',
  });
  assert.deepEqual(await fetchPoolCandles('solana', '0x' + 'a'.repeat(40), 10), {
    ok: false,
    reason: 'INVALID_POOL_ADDRESS',
  });
});
