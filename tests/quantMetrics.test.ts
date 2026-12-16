import test from 'node:test';
import assert from 'node:assert/strict';
import { ArrsInputs, computeArrs } from '../src/scoring/quantMetrics';
import { arrsRating } from '../src/scoring/arrs';

const complete: ArrsInputs = {
  marketCapUsd: 40_000_000,
  fdvUsd: 80_000_000,
  liquidityUsd: 2_000_000,
  volume24hUsd: 8_400_000, // VLV = 4.2
  unlockPct90d: 3.5,
  top10HolderPct: 24,
  narrativeScore: 92,
  smartMoneyNetFlow24hUsd: 380_000,
  teamLockType: 'multi-sig',
  buyTaxPct: 0,
  sellTaxPct: 0,
  isHoneypot: false,
};

test('complete inputs: hand-computed ARRS = 0.3·100 + 0.25·92 + 0.25·80 + 0.2·85 = 90', () => {
  const r = computeArrs(complete);
  assert.equal(r.status, 'COMPLETE');
  if (r.status !== 'COMPLETE') return;
  assert.equal(r.arrsScore, 90);
  assert.deepEqual(r.breakdown, {
    liquidityDepthScore: 100,
    narrativeStrengthScore: 92,
    whaleAccumulationScore: 80,
    unlockPressureScore: 85,
  });
  assert.equal(r.vlv, 4.2);
  assert.equal(r.dilutionIndex, 2);
  assert.equal(r.rules.marketCap, 'PASS');
  assert.equal(r.rules.teamVesting, 'PASS');
  assert.equal(r.rules.antiHoneypot, 'PASS');
});

test('missing smart-money flow yields DATA_INCOMPLETE and NO score (no fabricated default)', () => {
  const r = computeArrs({ ...complete, smartMoneyNetFlow24hUsd: null });
  assert.equal(r.status, 'DATA_INCOMPLETE');
  assert.ok(!('arrsScore' in r), 'no arrsScore may be produced');
  if (r.status !== 'DATA_INCOMPLETE') return;
  assert.deepEqual(r.missingInputs, ['smartMoneyNetFlow24hUsd']);
  assert.equal(r.vlv, 4.2, 'measured values are still reported');
});

test('missing narrative and unlock are both reported', () => {
  const r = computeArrs({ ...complete, narrativeScore: null, unlockPct90d: null });
  assert.equal(r.status, 'DATA_INCOMPLETE');
  if (r.status !== 'DATA_INCOMPLETE') return;
  assert.deepEqual(r.missingInputs.sort(), ['narrativeScore', 'unlockPct90d']);
});

test('volume is never derived from liquidity (no 4.2× fabrication)', () => {
  const r = computeArrs({ ...complete, volume24hUsd: null });
  assert.equal(r.status, 'DATA_INCOMPLETE');
  if (r.status !== 'DATA_INCOMPLETE') return;
  assert.equal(r.vlv, null);
  assert.ok(r.missingInputs.includes('volume24hUsd'));
});

test('unverified rules are UNVERIFIED, not PASS', () => {
  const r = computeArrs({ ...complete, teamLockType: null, isHoneypot: null });
  assert.equal(r.rules.teamVesting, 'UNVERIFIED');
  assert.equal(r.rules.antiHoneypot, 'UNVERIFIED');
});

test('failing rules are FAIL', () => {
  const r = computeArrs({ ...complete, marketCapUsd: 500_000_000, teamLockType: 'eoa', sellTaxPct: 9 });
  assert.equal(r.rules.marketCap, 'FAIL');
  assert.equal(r.rules.teamVesting, 'FAIL');
  assert.equal(r.rules.antiHoneypot, 'FAIL');
});

test('unlock beyond 10% floors the unlock component at zero', () => {
  const r = computeArrs({ ...complete, unlockPct90d: 50 });
  assert.equal(r.status, 'COMPLETE');
  if (r.status !== 'COMPLETE') return;
  assert.equal(r.breakdown.unlockPressureScore, 0);
});

test('score is always within 0–100 for complete inputs', () => {
  const r = computeArrs({ ...complete, narrativeScore: 250, smartMoneyNetFlow24hUsd: -5_000_000 });
  assert.equal(r.status, 'COMPLETE');
  if (r.status !== 'COMPLETE') return;
  assert.ok(r.arrsScore >= 0 && r.arrsScore <= 100);
});

test('arrsRating thresholds', () => {
  assert.equal(arrsRating(70), 'high');
  assert.equal(arrsRating(69), 'medium');
  assert.equal(arrsRating(50), 'medium');
  assert.equal(arrsRating(49), 'low');
});
