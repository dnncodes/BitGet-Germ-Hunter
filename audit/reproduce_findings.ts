/**
 * GERM v3.2 independent audit — reproduction harness.
 *
 * Runs the REAL application modules against fixed inputs and prints the observed
 * values for every numeric claim made in audit/GERM_v3.2_INDEPENDENT_AUDIT.md.
 * It is a diagnostic, not a regression suite: it prints OBSERVED values and does
 * not assert the spec-required behaviour (those are listed as findings).
 *
 * Run:  npx tsx audit/reproduce_findings.ts
 */
import { computeARRS, arrsRating } from '../src/scoring/arrs';
import { computeQuantMetrics } from '../src/types/schemas';
import { evaluateHardGates, evaluateAndScoreUniverse } from '../src/engine/quantEngine';
import { DEFAULT_SCAN_CONFIG, RawTokenCandidate } from '../src/engine/scanTypes';

const show = (label: string, value: unknown) =>
  console.log(`${label.padEnd(62)} ${JSON.stringify(value)}`);

const nowIso = '2026-12-11T20:00:00.000Z';
const nowMs = Date.parse('2026-12-11T20:05:00.000Z');

// ---------------------------------------------------------------------------
// F-01: computeQuantMetrics fabricates whale flow / narrative / unlock inputs
// ---------------------------------------------------------------------------
const omitted = computeQuantMetrics({
  marketCap: 30e6,
  fdv: 60e6,
  liquidityUsd: 2e6,
  volume24hUsd: 6e6,
});
show('F-01a omitted whale/narrative inputs -> smnf24hUsd', omitted.smnf24hUsd);
show('F-01a omitted whale/narrative inputs -> smnfPassed', omitted.smnfPassed);
show('F-01a omitted whale/narrative inputs -> narrative score', omitted.arrsBreakdown.narrativeStrengthScore);
show('F-01a omitted whale/narrative inputs -> ARRS', omitted.arrsScore);

const explicitBearish = computeQuantMetrics({
  marketCap: 30e6,
  fdv: 60e6,
  liquidityUsd: 2e6,
  volume24hUsd: 6e6,
  whaleNetFlow24hUsd: -1,
  narrativeScore: 0,
});
show('F-01b explicit whale=-1, narrative=0 -> ARRS', explicitBearish.arrsScore);

// ---------------------------------------------------------------------------
// F-02: two ARRS implementations, same economics, different answers
// ---------------------------------------------------------------------------
const liq = 2_000_000;
const vol = 8_400_000; // VLV = 4.2
const schemasArrs = computeQuantMetrics({
  marketCap: 40e6,
  fdv: 80e6,
  liquidityUsd: liq,
  volume24hUsd: vol,
  whaleNetFlow24hUsd: 380_000,
  unlocksNext90DaysPct: 3.5,
  top10ConcentrationPct: 24,
  narrativeScore: 92,
});
show('F-02a schemas.ts computeQuantMetrics ARRS', schemasArrs.arrsScore);
show('F-02a schemas.ts breakdown', schemasArrs.arrsBreakdown);

// scoring/arrs.ts documents smnf as normalised -100..100; feeding USD saturates it
show('F-02b scoring/arrs.ts fed USD 380,000 as smnf', computeARRS({
  vlv: 4.2,
  liquidityUsd: liq,
  narrativeStrength: 92,
  smnf24h: 380_000,
  unlockPressure90d: 3.5,
}));
const normalisedArrs = computeARRS({
  vlv: 4.2,
  liquidityUsd: liq,
  narrativeStrength: 92,
  smnf24h: 50,
  unlockPressure90d: 3.5,
});
show('F-02c scoring/arrs.ts with smnf=+50 (documented unit)', { score: normalisedArrs, rating: arrsRating(normalisedArrs) });

// ---------------------------------------------------------------------------
// F-03: unit-price bias in the hard gate (identical fundamentals, different price)
// ---------------------------------------------------------------------------
const baseCandidate = {
  tokenId: 'base_0x1111111111111111111111111111111111111111',
  symbol: 'X',
  name: 'X',
  chain: 'Base',
  contractAddress: '0x1111111111111111111111111111111111111111',
  pairAddress: '0x2222222222222222222222222222222222222222',
  quoteSymbol: 'WETH',
  dexId: 'dex',
  fetchedAt: nowIso,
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
  discoveryOrigin: 'AUDIT_FIXTURE',
  provenance: {},
  candleCloses: [],
  candleLows: [],
  candleSource: 'none',
} as unknown as RawTokenCandidate;

for (const price of [0.9, 1.05, 5.0]) {
  const gates = evaluateHardGates(
    { ...baseCandidate, priceUsd: price, secondaryPriceUsd: price },
    DEFAULT_SCAN_CONFIG,
    nowMs
  );
  show(`F-03 identical fundamentals @ $${price} -> status`, gates.status);
  show(`F-03 identical fundamentals @ $${price} -> price reasons`,
    gates.disqualificationReasons.filter((r) => r.startsWith('PRICE')));
}

// ---------------------------------------------------------------------------
// F-04: composite score for a candidate with no verified provenance qualifies
// ---------------------------------------------------------------------------
const [snap] = evaluateAndScoreUniverse(
  [{ ...baseCandidate, priceUsd: 0.5, secondaryPriceUsd: 0.5 }],
  'audit-run-1',
  DEFAULT_SCAN_CONFIG,
  nowMs
);
show('F-04 single candidate -> status', snap.status);
show('F-04 single candidate -> quantScore / qualScore / composite',
  [snap.quantScore, snap.qualScore, snap.compositeScore]);
show('F-04 single candidate -> verified provenance fields',
  Object.values(snap.provenance).filter((p) => p.verified).length);
show('F-04 single candidate -> disqualification reasons', snap.disqualificationReasons);
