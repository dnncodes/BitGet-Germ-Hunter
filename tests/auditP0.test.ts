// Regression tests for the P0 blockers found in the institutional audit (docs/AUDIT.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCompositeCompletenessCap,
  computeStructuralTradePlan,
  INCOMPLETE_COMPOSITE_CAP,
  resolveBitgetListing,
} from '../src/engine/quantEngine';
import { DEFAULT_SCAN_CONFIG } from '../src/engine/scanTypes';

const unverifiedHighVol = {
  sampleCount: 0,
  barLogStdDev: 0.01,
  horizonHours: 24,
  fatTailMultiplier: 1.25,
  scaledVolatilityPct: 4.0, // the fallback proxy floor; must not drive the stop when unverified
  candleSource: 'Unverified / Quote Delta Fallback',
  verified: false,
};

const verifiedLowVol = {
  ...unverifiedHighVol,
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

test('P0 volatility: an unverified fallback volatility cannot tighten the stop-loss', () => {
  const plan = computeStructuralTradePlan(1.0, unverifiedHighVol, noRegression, undefined, DEFAULT_SCAN_CONFIG);
  assert.equal(plan.stopLossPct, DEFAULT_SCAN_CONFIG.stopLossPct);
  assert.equal(plan.stopLossMethod, 'MAX_STOP_CAP');
});

test('P0 volatility: a verified low volatility still tightens the stop (no regression)', () => {
  const plan = computeStructuralTradePlan(1.0, verifiedLowVol, noRegression, undefined, DEFAULT_SCAN_CONFIG);
  assert.ok(plan.stopLossPct < DEFAULT_SCAN_CONFIG.stopLossPct);
  assert.equal(plan.stopLossMethod, 'VOLATILITY_REGRESSION');
});

test('P0 composite: DISQUALIFIED tokens get a zero composite score', () => {
  const result = applyCompositeCompletenessCap({
    status: 'DISQUALIFIED',
    compositeScore: 80,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: true,
  });
  assert.equal(result.compositeScore, 0);
  assert.equal(result.capReason, 'DISQUALIFIED_GATES');
});

test('P0 composite: missing GoPlus audit caps the composite at the incomplete ceiling', () => {
  const result = applyCompositeCompletenessCap({
    status: 'QUALIFIED',
    compositeScore: 80,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: false,
  });
  assert.equal(result.compositeScore, INCOMPLETE_COMPOSITE_CAP);
  assert.match(result.capReason ?? '', /GOPLUS_UNVERIFIED/);
});

test('P0 composite: fully verified inputs leave the composite unchanged', () => {
  const result = applyCompositeCompletenessCap({
    status: 'QUALIFIED',
    compositeScore: 72.4,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: true,
  });
  assert.equal(result.compositeScore, 72);
  assert.equal(result.capReason, null);
});

test('P0 venue match: a ticker-only match never produces a Bitget listing', () => {
  const cexPrices = new Map<string, number>([['AEON', 0.0123]]);
  const result = resolveBitgetListing({
    chainId: 'bsc',
    contractAddress: '0x000000000000000000000000000000000000dEaD',
    cexPriceBySymbol: cexPrices,
    verifiedMappings: [],
  });
  assert.equal(result.listed, false);
  assert.equal(result.secondaryPriceUsd, null);
});

test('P0 venue match: only a verified chain+contract mapping yields the CEX price', () => {
  const cexPrices = new Map<string, number>([['AEON', 0.0123]]);
  const result = resolveBitgetListing({
    chainId: 'BSC',
    contractAddress: '0xABCDEF0000000000000000000000000000000001',
    cexPriceBySymbol: cexPrices,
    verifiedMappings: [
      { chainId: 'bsc', contractAddress: '0xabcdef0000000000000000000000000000000001', cexBase: 'AEON' },
    ],
  });
  assert.equal(result.listed, true);
  assert.equal(result.secondaryPriceUsd, 0.0123);
});

test('P0 venue match: same contract on another chain does not match', () => {
  const cexPrices = new Map<string, number>([['AEON', 0.0123]]);
  const result = resolveBitgetListing({
    chainId: 'eth',
    contractAddress: '0xabcdef0000000000000000000000000000000001',
    cexPriceBySymbol: cexPrices,
    verifiedMappings: [
      { chainId: 'bsc', contractAddress: '0xabcdef0000000000000000000000000000000001', cexBase: 'AEON' },
    ],
  });
  assert.equal(result.listed, false);
});
