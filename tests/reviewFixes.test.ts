import test from 'node:test';
import assert from 'node:assert/strict';
import { canOfferBuy, emptyCapabilities, ChainEntry } from '../src/wallet/capabilities';
import { canGenerateScore, STAGES, StageRecord } from '../src/discovery/stages';
import { computePosition, LedgerEntry } from '../src/portfolio/pnl';
import { buildVolumeProfile, Bar } from '../src/analytics/volumeProfile';
import { adx } from '../src/analytics/priceAction';
import { RateLimiter } from '../src/mcp/pluginRegistry';

const baseChain = (): ChainEntry => ({
  chainId: 'eip155:1',
  name: 'Test',
  nativeAsset: 'ETH',
  adapter: 'EVM_INJECTED',
  capabilities: emptyCapabilities(),
  verifications: [],
});

test('canOfferBuy ignores raw capability values without sourced verifications', () => {
  const chain = baseChain();
  chain.capabilities.SWAP_QUOTE = 'VERIFIED';
  chain.capabilities.TRANSACTION_SIGNING = 'VERIFIED';
  chain.capabilities.TRANSACTION_BROADCAST = 'VERIFIED';
  assert.equal(canOfferBuy(chain), false);
});

test('canGenerateScore requires every earlier stage in order', () => {
  const now = '2026-01-01T00:00:00Z';
  // Skip stage index 1: the security stage cannot be reached out of order.
  const records: StageRecord[] = [0, 2, 3, 4, 5].map((i) => ({
    stage: STAGES[i],
    completedAt: now,
    evidenceSource: 'src',
  }));
  assert.equal(canGenerateScore(records).ok, false);
});

test('computePosition snaps float residue to zero after a full exit', () => {
  const entries: LedgerEntry[] = [
    { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 0.1, priceUsd: 1, timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 0.2, priceUsd: 1, timestamp: '2026-01-02T00:00:00Z' },
    { kind: 'TRADE', side: 'SELL', venue: 'bitget:spot', quantity: 0.3, priceUsd: 2, timestamp: '2026-01-03T00:00:00Z' },
  ];
  const pos = computePosition(entries);
  assert.equal(pos.quantity, 0);
  assert.equal(pos.averageCostUsd, null);
});

test('computePosition prorates the sell fee when an oversell is truncated', () => {
  // Hold 5 at $1; sell 10 at $2 with a $3 fee. Only 5 is sold, so only half the fee applies.
  // Realized = 5 * (2 - 1) - 3 * (5 / 10) = 3.5
  const entries: LedgerEntry[] = [
    { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 5, priceUsd: 1, timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'TRADE', side: 'SELL', venue: 'bitget:spot', quantity: 10, priceUsd: 2, feeUsd: 3, timestamp: '2026-01-02T00:00:00Z' },
  ];
  const pos = computePosition(entries);
  assert.ok(Math.abs(pos.realizedPnlUsd - 3.5) < 1e-9);
});

test('computePosition warns on oversell instead of silently truncating', () => {
  const entries: LedgerEntry[] = [
    { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 1, priceUsd: 1, timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'TRADE', side: 'SELL', venue: 'bitget:spot', quantity: 2, priceUsd: 1, timestamp: '2026-01-02T00:00:00Z' },
  ];
  const pos = computePosition(entries);
  assert.ok(pos.warnings.length > 0);
});

test('volume profile with zero median volume reports no volume nodes', () => {
  const bars: Bar[] = Array.from({ length: 20 }, (_, i) => ({
    high: 10 + i * 0.1,
    low: 9.9 + i * 0.1,
    close: 10 + i * 0.1,
    volume: 0,
  }));
  const p = buildVolumeProfile(bars, 10);
  assert.deepEqual(p?.highVolumeNodes ?? [], []);
  assert.deepEqual(p?.lowVolumeNodes ?? [], []);
});

test('ADX is defined at exactly n = 2 * period', () => {
  const period = 5;
  const n = 2 * period;
  const highs: number[] = [];
  const lows: number[] = [];
  const closes: number[] = [];
  for (let i = 0; i < n; i++) {
    const base = 100 + i;
    highs.push(base + 1);
    lows.push(base - 1);
    closes.push(base);
  }
  const out = adx(highs, lows, closes, period);
  assert.notEqual(out[n - 1], null);
});

test('RateLimiter does not lose tokens on a backwards clock', () => {
  const limiter = new RateLimiter(2, 1_000_000);
  assert.equal(limiter.tryTake(1_000_000), true);
  assert.equal(limiter.tryTake(1_000_000), true);
  // Clock moves backwards: no refill, and no token is removed from a valid bucket.
  assert.equal(limiter.tryTake(500_000), false);
  // Forward time after the backwards read still refills normally.
  assert.equal(limiter.tryTake(1_000_000 + 60_000), true);
});
