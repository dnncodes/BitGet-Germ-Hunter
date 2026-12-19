// Deterministic replay (audit Step A). Replays frozen observed tokens through the real
// gate -> scoring -> ranking -> Telegram formatter path and asserts the audit contract.
// Fixture: tests/fixtures/audit-replay.json (values captured from a live scan, see its "note").
import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/audit-replay.json';
import { makeCandidate, NOW_MS } from './support/candidates';
import {
  evaluateAndScoreUniverse,
  formatCompactUsd,
  formatPriceUsd,
  resolveBitgetListing,
} from '../src/engine/quantEngine';
import {
  applyCompositeRanking,
  buildCleanTelegramSniperRecord,
  buildDeterministicClientOid,
} from '../src/engine/groundedNarrative';
import { DEFAULT_SCAN_CONFIG, type RawTokenCandidate } from '../src/engine/scanTypes';

const RUN = 'run_replay_fixture';
// Bitget spot tickers observed in the same live scan (AEONUSDT is the CEX ticker collision).
const BITGET_SPOT_PRICE_BY_BASE = new Map<string, number>([['AEON', 0.01449]]);

type FixtureToken = (typeof fixture.tokens)[number];

function toCandidate(t: FixtureToken): RawTokenCandidate {
  const listing = resolveBitgetListing({
    chainId: t.chain,
    contractAddress: t.contractAddress,
    decimals: 18,
    cexPriceBySymbol: BITGET_SPOT_PRICE_BY_BASE,
    verifiedMappings: [], // no verified chain+contract mapping exists yet
  });
  return makeCandidate({
    tokenId: `${t.chain.toLowerCase()}_${t.contractAddress.toLowerCase()}`,
    symbol: t.symbol,
    name: t.symbol,
    chain: t.chain,
    contractAddress: t.contractAddress,
    priceUsd: t.priceUsd,
    liquidityUsd: t.liquidityUsd,
    marketCapUsd: t.marketCapUsd,
    fdvUsd: t.fdvUsd,
    volume24hUsd: t.volume24hUsd,
    priceChange1hPct: t.priceChange1hPct,
    priceChange24hPct: t.priceChange24hPct,
    securityAuditStatus: t.securityAuditStatus as RawTokenCandidate['securityAuditStatus'],
    securityRiskScore: t.securityRiskScore,
    secondaryPriceUsd: null,
    verifiedExchangeListings: listing.listed ? ['Bitget'] : [],
    candleCloses: [], // observed: 0 bars hydrated
    candleLows: [],
    candleHighs: [],
    candleSource: 'Unverified / Quote Delta Fallback',
  });
}

const candidates = fixture.tokens.map(toCandidate);
const snapshots = applyCompositeRanking(
  evaluateAndScoreUniverse(candidates, RUN, DEFAULT_SCAN_CONFIG, NOW_MS),
  DEFAULT_SCAN_CONFIG
);
const byBase = (symbol: string) => {
  const s = snapshots.find((x) => x.symbol === symbol);
  assert.ok(s, `fixture token ${symbol} missing from replay output`);
  return s;
};

// Assertion 1: non-crypto equities, wrapped BTC, stablecoins and price > $1.00 are hard-excluded.
test('replay 1a: tokenized equity, wrapped BTC and stablecoin are excluded by asset class', () => {
  for (const symbol of ['NVDAC', 'CIRBTC', 'USDG']) {
    const s = byBase(symbol);
    assert.equal(s.status, 'DISQUALIFIED', symbol);
    assert.ok(s.disqualificationReasons.some((r) => r.startsWith('ASSET_CLASS_EXCLUDED')), symbol);
    assert.equal(s.compositeScore, 0, `${symbol} must carry no composite score`);
  }
});

test('replay 1b: price above the $1.00 ceiling is excluded before any ranking', () => {
  const s = byBase('MORPHO');
  assert.equal(s.status, 'DISQUALIFIED');
  assert.ok(s.disqualificationReasons.some((r) => r.startsWith('PRICE_CEILING')));
  assert.equal(s.compositeScore, 0);
  assert.equal(s.rank, null);
});

// Assertion 2: cross-venue matching rejects ticker-only collisions.
test('replay 2a: AEON (Base CA) is not matched to Bitget AEONUSDT by ticker', () => {
  const s = byBase('AEON');
  assert.deepEqual(s.verifiedExchangeListings, []);
  assert.equal(s.secondaryPriceUsd, null);
  assert.equal(s.sourceDivergencePct, null, 'no CEX price means no divergence can be computed');
  assert.notEqual(s.status, 'CONFLICTED', 'a ticker collision must not produce a CONFLICTED status');
});

test('replay 2b: no token in the replay claims a Bitget listing', () => {
  assert.equal(snapshots.filter((s) => s.verifiedExchangeListings.includes('Bitget')).length, 0);
});

// Assertion 3: fail-closed for missing bars. DRB has GoPlus VERIFIED but 0 OHLCV bars.
test('replay 3a: 0-bar volatility is labelled (est) and never shown as verified', () => {
  const s = byBase('DRB');
  assert.equal(s.quantBreakdown.volatility.verified, false);
  assert.ok(s.quantBreakdown.volatility.scaledVolatilityPct > 0);
  const { text } = buildCleanTelegramSniperRecord(s, DEFAULT_SCAN_CONFIG);
  assert.ok(text.includes('σ: UNVERIFIED '), 'outbound sigma must read UNVERIFIED');
  assert.ok(!text.includes('7.5%'), 'outbound message must not print the 6% floor x 1.25 = 7.5% figure');
});

test('replay 3b: 0-bar tokens cannot exceed the incomplete composite ceiling of 49', () => {
  const s = byBase('DRB');
  assert.ok(s.compositeScore <= 49, `DRB composite ${s.compositeScore} must be capped at 49`);
});

// Telegram payload binding: every numeric field in the outbound message must equal the snapshot.
test('telegram parity: outbound fields equal the snapshot object for every replayed token', () => {
  for (const s of snapshots) {
    const { text, clientOid, bitgetExecutionUrl } = buildCleanTelegramSniperRecord(s, DEFAULT_SCAN_CONFIG);
    const vol = s.quantBreakdown.volatility;
    const expected = {
      price: formatPriceUsd(s.tradePlan.entryPrice),
      liq: formatCompactUsd(s.liquidityUsd),
      mcap: formatCompactUsd(s.marketCapUsd),
      sigma: vol.verified ? `${vol.scaledVolatilityPct.toFixed(1)}%` : 'UNVERIFIED',
      sl: formatPriceUsd(s.tradePlan.stopLossPrice),
      tp1: formatPriceUsd(s.tradePlan.targetPrices[0].priceUsd),
      tp2: formatPriceUsd(s.tradePlan.targetPrices[1].priceUsd),
      tp3: formatPriceUsd(s.tradePlan.targetPrices[2].priceUsd),
      runId: s.runId,
    };
    assert.ok(text.includes(`Price: ${expected.price} `), `${s.symbol} price`);
    assert.ok(text.includes(`Liq: ${expected.liq} | MCap: ${expected.mcap}`), `${s.symbol} liq/mcap`);
    assert.ok(text.includes(`σ: ${expected.sigma} |`), `${s.symbol} sigma ${expected.sigma}`);
    assert.ok(text.includes(`SL ${expected.sl} `), `${s.symbol} stop`);
    assert.ok(text.includes(`TP1 ${expected.tp1} | TP2 ${expected.tp2} | TP3 ${expected.tp3}`), `${s.symbol} targets`);
    assert.ok(text.includes(`Run: ${expected.runId} `), `${s.symbol} run_id`);
    assert.equal(clientOid, buildDeterministicClientOid(s.runId, s.tokenId), `${s.symbol} clientOid`);
    assert.ok(bitgetExecutionUrl.includes(clientOid), `${s.symbol} clientOid present in execution URL`);
  }
});
