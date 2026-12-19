// Unit tests for the venue resolver and completeness cap (audit P0-1, P0-2).
// The positive path uses a deterministic local fixture, so it needs no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fixtureJson from './fixtures/verified_token_map.json';
import {
  applyCompositeCompletenessCap,
  INCOMPLETE_COMPOSITE_CAP,
  resolveBitgetListing,
  type VerifiedCexMapping,
} from '../src/engine/quantEngine';

const fixtureMap: VerifiedCexMapping[] = (fixtureJson.entries as VerifiedCexMapping[]).map((e) => ({ ...e }));

const TEST_CA = fixtureMap[0].contractAddress; // 0x...c1, base, 18 decimals
const TEST_CEX_PRICES = new Map<string, number>([['TESTCOIN', 0.5]]);

const AEON_BASE = '0xBf8E8f0e8866a7052F948C16508644347c57aba3';
const AEON_CEX = new Map<string, number>([['AEON', 0.01449]]); // Bitget AEONUSDT, observed

// Positive path: exact (chainId, contractAddress, decimals) match from the fixture.
test('P0-1 positive: exact chain+contract+decimals match passes the gate with the CEX price', () => {
  const r = resolveBitgetListing({
    chainId: 'BASE',
    contractAddress: TEST_CA.toUpperCase().replace('0X', '0x'),
    decimals: 18,
    cexPriceBySymbol: TEST_CEX_PRICES,
    verifiedMappings: fixtureMap,
  });
  assert.equal(r.listed, true);
  assert.equal(r.secondaryPriceUsd, 0.5);
});

// Positive path must be strict on decimals: a different decimals value is a different token.
test('P0-1 positive: same chain+contract with different decimals is rejected', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: TEST_CA,
    decimals: 6,
    cexPriceBySymbol: TEST_CEX_PRICES,
    verifiedMappings: fixtureMap,
  });
  assert.equal(r.listed, false);
});

// Missing decimals never matches, even with a correct chain+contract.
test('P0-1 positive: missing decimals fails closed', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: TEST_CA,
    decimals: null,
    cexPriceBySymbol: TEST_CEX_PRICES,
    verifiedMappings: fixtureMap,
  });
  assert.equal(r.listed, false);
});

// Negative path: ticker-only collision (Base AEON vs Bitget AEONUSDT) stays hard-blocked, even
// when the fixture is loaded, because the fixture has no entry for that contract.
test('P0-1 collision: ticker-only AEON collision stays blocked with the fixture loaded', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: AEON_BASE,
    decimals: 18,
    cexPriceBySymbol: AEON_CEX,
    verifiedMappings: fixtureMap,
  });
  assert.equal(r.listed, false);
  assert.equal(r.secondaryPriceUsd, null);
});

test('P0-1 collision: no mapping at all never claims a listing for AEON', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: AEON_BASE,
    decimals: 18,
    cexPriceBySymbol: AEON_CEX,
    verifiedMappings: [],
  });
  assert.equal(r.listed, false);
});

test('P0-1 collision: same contract on another chain does not match the fixture', () => {
  const r = resolveBitgetListing({
    chainId: 'eth',
    contractAddress: TEST_CA,
    decimals: 18,
    cexPriceBySymbol: TEST_CEX_PRICES,
    verifiedMappings: fixtureMap,
  });
  assert.equal(r.listed, false);
});

test('P0-1 mapping exists but CEX price is missing: fails closed', () => {
  const r = resolveBitgetListing({
    chainId: 'base',
    contractAddress: TEST_CA,
    decimals: 18,
    cexPriceBySymbol: new Map(),
    verifiedMappings: fixtureMap,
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
