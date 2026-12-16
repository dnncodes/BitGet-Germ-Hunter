import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAndScoreUniverse, evaluateHardGates } from '../src/engine/quantEngine';
import { DEFAULT_SCAN_CONFIG, RawTokenCandidate } from '../src/engine/scanTypes';

// Regression for audit F-04 / H-7: a candidate with no verified provenance qualified (composite 68).
const nowIso = '2026-12-11T20:00:00.000Z';
const nowMs = Date.parse('2026-12-11T20:05:00.000Z');

const sparse = {
  tokenId: 'base_0x1111111111111111111111111111111111111111',
  symbol: 'X',
  name: 'X',
  chain: 'Base',
  contractAddress: '0x1111111111111111111111111111111111111111',
  pairAddress: '0x2222222222222222222222222222222222222222',
  quoteSymbol: 'WETH',
  dexId: 'dex',
  fetchedAt: nowIso,
  priceUsd: 0.5,
  secondaryPriceUsd: 0.5,
  priceChange1hPct: 1,
  priceChange24hPct: 5,
  priceChange7dPct: 10,
  volume1hUsd: 100_000,
  volume24hUsd: 3_000_000,
  liquidityUsd: 2_000_000,
  marketCapUsd: 40_000_000,
  fdvUsd: 60_000_000,
  buys24h: 500,
  sells24h: 400,
  holderConcentrationPct: 15,
  unlockRiskScore: 5,
  securityRiskScore: 5,
  securityAuditStatus: 'VERIFIED',
  isHoneypot: false,
  buyTaxPct: 0,
  sellTaxPct: 0,
  verifiedExchangeListings: ['Bitget'],
  discoveryOrigin: 'REGRESSION',
  provenance: {},
  candleCloses: [],
  candleLows: [],
  candleSource: 'none',
} as unknown as RawTokenCandidate;

test('H-7: a candidate with zero verified provenance cannot be QUALIFIED', () => {
  const gates = evaluateHardGates(sparse, DEFAULT_SCAN_CONFIG, nowMs);
  assert.notEqual(gates.status, 'QUALIFIED');
  assert.ok(gates.disqualificationReasons.some((r) => r.startsWith('DATA_INCOMPLETE:')));
  const [snap] = evaluateAndScoreUniverse([sparse], 'regression-run', DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(snap.status, 'WATCH');
});

test('H-7: three verified provenance fields are sufficient for the gate', () => {
  const v = { source: 'DexScreener', fetchedAt: nowIso, httpStatus: 200, verified: true };
  const full = { ...sparse, provenance: { priceUsd: v, liquidityUsd: v, securityRiskScore: v } } as RawTokenCandidate;
  const gates = evaluateHardGates(full, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(gates.disqualificationReasons.some((r) => r.startsWith('DATA_INCOMPLETE:')), false);
});
