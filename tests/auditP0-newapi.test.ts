// Tests for P0 symbols added by the fix. These import new exports, so they cannot run on the
// pre-fix baseline; that is expected and is reported as "not runnable" rather than as a pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCompositeCompletenessCap,
  INCOMPLETE_COMPOSITE_CAP,
  resolveBitgetListing,
} from '../src/engine/quantEngine';

const AEON_BASE = '0xBf8E8f0e8866a7052F948C16508644347c57aba3';
const cexAeon = new Map<string, number>([['AEON', 0.01449]]); // Bitget AEONUSDT observed price

// P0-1: ticker-only collision must not claim a listing (Base AEON is not Bitget AEON).
test('P0-1 ticker-only collision does not claim a Bitget listing', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: AEON_BASE,
    cexPriceBySymbol: cexAeon,
    verifiedMappings: [],
  });
  assert.equal(r.listed, false);
  assert.equal(r.secondaryPriceUsd, null);
});

// P0-1: a verified chain+contract mapping yields the CEX price.
test('P0-1 verified chain+contract mapping yields the CEX price', () => {
  const r = resolveBitgetListing({
    chainId: 'BASE',
    contractAddress: AEON_BASE.toUpperCase().replace('0X', '0x'),
    cexPriceBySymbol: cexAeon,
    verifiedMappings: [{ chainId: 'base', contractAddress: AEON_BASE.toLowerCase(), cexBase: 'AEON' }],
  });
  assert.equal(r.listed, true);
  assert.equal(r.secondaryPriceUsd, 0.01449);
});

// P0-1: same contract on another chain must not match.
test('P0-1 same contract on another chain does not match', () => {
  const r = resolveBitgetListing({
    chainId: 'eth',
    contractAddress: AEON_BASE,
    cexPriceBySymbol: cexAeon,
    verifiedMappings: [{ chainId: 'base', contractAddress: AEON_BASE.toLowerCase(), cexBase: 'AEON' }],
  });
  assert.equal(r.listed, false);
});

// P0-2: pure completeness cap contract.
test('P0-2 completeness cap: DISQUALIFIED is zero, missing GoPlus caps at 49, verified unchanged', () => {
  const disq = applyCompositeCompletenessCap({
    status: 'DISQUALIFIED',
    compositeScore: 80,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: true,
  });
  assert.equal(disq.compositeScore, 0);

  const capped = applyCompositeCompletenessCap({
    status: 'QUALIFIED',
    compositeScore: 80,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: false,
  });
  assert.equal(capped.compositeScore, INCOMPLETE_COMPOSITE_CAP);

  const ok = applyCompositeCompletenessCap({
    status: 'QUALIFIED',
    compositeScore: 72.4,
    volatilityVerified: true,
    regressionVerified: true,
    goPlusVerified: true,
  });
  assert.equal(ok.compositeScore, 72);
  assert.equal(ok.capReason, null);
});
