// P0 audit regression tests. Every test here calls only symbols that exist on the pre-fix
// baseline (0075c2b), so a red run on the baseline is a real behavioural failure, not an import error.
// Tests for symbols added by the fix live in auditP0-newapi.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStructuralTradePlan,
  evaluateAndScoreUniverse,
  evaluateHardGates,
} from '../src/engine/quantEngine';
import { applyCompositeRanking } from '../src/engine/groundedNarrative';
import { DEFAULT_SCAN_CONFIG } from '../src/engine/scanTypes';
import { makeCandidate, NOW_MS } from './support/candidates';

const RUN = 'run_audit_test';

const unverifiedVol = {
  sampleCount: 0,
  barLogStdDev: 0.01,
  horizonHours: 24,
  fatTailMultiplier: 1.25,
  scaledVolatilityPct: 4.0, // fallback proxy floor
  candleSource: 'Unverified / Quote Delta Fallback',
  verified: false,
};

const verifiedVol = {
  ...unverifiedVol,
  sampleCount: 24,
  scaledVolatilityPct: 5.0,
  candleSource: 'Live 1h OHLCV',
  verified: true,
};

const noRegression = {
  sampleCount: 0,
  interceptAlpha: 0,
  slopeBeta: 0,
  slopePctPerBar: 0,
  residualStdError: 0,
  rSquared: 0,
  slopeDirection: 'UNVERIFIED' as const,
  lowerBandPrice: null,
  upperBandPrice: null,
  verified: false,
};

// 1. P0-3: unverified fallback volatility must not tighten the stop-loss.
test('P0-3 unverified fallback volatility cannot tighten the stop-loss', () => {
  const plan = computeStructuralTradePlan(1.0, unverifiedVol, noRegression, undefined, DEFAULT_SCAN_CONFIG);
  assert.equal(plan.stopLossPct, DEFAULT_SCAN_CONFIG.stopLossPct);
});

// 2. Control: verified volatility still tightens the stop (guards against over-correction).
test('P0-3 control: verified low volatility still tightens the stop-loss', () => {
  const plan = computeStructuralTradePlan(1.0, verifiedVol, noRegression, undefined, DEFAULT_SCAN_CONFIG);
  assert.ok(plan.stopLossPct < DEFAULT_SCAN_CONFIG.stopLossPct);
});

// 3. P0-2: a DISQUALIFIED token must not carry a composite score.
test('P0-2 DISQUALIFIED token composite score is zero', () => {
  const [snap] = evaluateAndScoreUniverse(
    [makeCandidate({ priceUsd: 5.0 })], // above the $1.00 ceiling
    RUN,
    DEFAULT_SCAN_CONFIG,
    NOW_MS
  );
  assert.equal(snap.status, 'DISQUALIFIED');
  assert.equal(snap.compositeScore, 0);
});

// 4. P0-2 on the LIVE path: runLiveScan ranks with applyCompositeRanking. This must not recompute
//    a composite for a DISQUALIFIED token (this path bypassed the first fix before it was patched).
test('P0-2 live ranking path keeps DISQUALIFIED composite at zero', () => {
  const [scored] = evaluateAndScoreUniverse([makeCandidate({ priceUsd: 5.0 })], RUN, DEFAULT_SCAN_CONFIG, NOW_MS);
  const [ranked] = applyCompositeRanking([scored], DEFAULT_SCAN_CONFIG);
  assert.equal(ranked.status, 'DISQUALIFIED');
  assert.equal(ranked.compositeScore, 0);
});

// 5. P0-2: unverified GoPlus audit caps the composite at 49 when the gate is relaxed.
test('P0-2 unverified GoPlus audit caps composite at 49', () => {
  const config = { ...DEFAULT_SCAN_CONFIG, requireGoPlusVerified: false };
  const [snap] = evaluateAndScoreUniverse(
    [makeCandidate({ securityAuditStatus: 'UNVERIFIED', securityRiskScore: 100 })],
    RUN,
    config,
    NOW_MS
  );
  const uncapped = 0.75 * snap.quantScore + 0.25 * snap.qualScore;
  assert.ok(uncapped > 49, `precondition: uncapped composite ${uncapped} must exceed 49`);
  assert.ok(snap.compositeScore <= 49, `composite ${snap.compositeScore} must be capped at 49`);
});

// 6. Asset class: observed non-target assets are excluded even when priced under $1.00.
test('asset class: observed equity, wrapped BTC and stablecoin contracts are excluded', () => {
  const observed = [
    '0xb20000000000000000000078ee7ce2fE4908108C', // NVDAC (tokenized equity)
    '0x72DFB2E44f59C5AD2bAFE84314E5b99a7cd5075E', // CIRBTC (wrapped BTC)
    '0x004B506865409877C9fA29bfb1eBA929984B9bbC', // USDG (stablecoin)
  ];
  for (const contractAddress of observed) {
    const gates = evaluateHardGates(
      makeCandidate({ contractAddress, priceUsd: 0.9 }),
      DEFAULT_SCAN_CONFIG,
      NOW_MS
    );
    assert.equal(gates.status, 'DISQUALIFIED', `${contractAddress} must be excluded`);
    assert.ok(
      gates.disqualificationReasons.some((r) => r.startsWith('ASSET_CLASS_EXCLUDED')),
      `${contractAddress} must carry ASSET_CLASS_EXCLUDED`
    );
  }
});

// 7. Control (original test 5): fully verified inputs leave the composite unchanged.
test('P0-2 control: fully verified inputs keep the composite as 0.75 quant + 0.25 qual', () => {
  const [snap] = evaluateAndScoreUniverse([makeCandidate()], RUN, DEFAULT_SCAN_CONFIG, NOW_MS);
  assert.equal(snap.status, 'QUALIFIED', 'precondition: candidate must qualify');
  assert.equal(snap.compositeScore, Math.round(0.75 * snap.quantScore + 0.25 * snap.qualScore));
});
