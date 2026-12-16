import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLogReturnVolatility,
  computeOlsLogRegression,
  computePositionSizingAndKelly,
  computeStructuralTradePlan,
  computeTradePlan,
  evaluateAndScoreUniverse,
  evaluateHardGates,
  isSnapshotStale,
  normalizeTaxToPercent,
} from '../src/engine/quantEngine';
import {
  applyCompositeRanking,
  buildAlertDedupKey,
  buildBitgetExecutionUrl,
  buildCleanTelegramSniperRecord,
  buildDeterministicClientOid,
  UNVERIFIED_LABEL,
  validateGroundedNarrative,
} from '../src/engine/groundedNarrative';
import { DEFAULT_SCAN_CONFIG, RawTokenCandidate } from '../src/engine/scanTypes';

function makeCandidate(overrides: Partial<RawTokenCandidate> = {}): RawTokenCandidate {
  const nowIso = new Date('2026-12-11T20:00:00.000Z').toISOString();
  return {
    tokenId: 'base_0x1111111111111111111111111111111111111111',
    symbol: 'ALPHA',
    name: 'Alpha Protocol',
    chain: 'Base',
    contractAddress: '0x1111111111111111111111111111111111111111',
    pairAddress: '0x2222222222222222222222222222222222222222',
    quoteSymbol: 'WETH',
    dexId: 'aerodrome',
    fetchedAt: nowIso,
    priceUsd: 0.42,
    secondaryPriceUsd: 0.425, // ~1.18% divergence (passes <= 5% gate)
    secondaryPriceSource: 'Bitget Spot V2',
    priceChange1hPct: 2.5,
    priceChange24hPct: 16.0,
    priceChange7dPct: 28.0,
    volume1hUsd: 450_000,
    volume24hUsd: 6_000_000,
    liquidityUsd: 2_500_000,
    marketCapUsd: 45_000_000,
    fdvUsd: 60_000_000,
    buys24h: 1200,
    sells24h: 800,
    holderConcentrationPct: 22,
    unlockRiskScore: 15,
    securityRiskScore: 10,
    securityAuditStatus: 'VERIFIED',
    isHoneypot: false,
    buyTaxPct: 0,
    sellTaxPct: 0,
    verifiedExchangeListings: ['Bitget'],
    provenance: {
      priceUsd: { source: 'DexScreener', fetchedAt: nowIso, httpStatus: 200, verified: true },
      liquidityUsd: { source: 'DexScreener', fetchedAt: nowIso, httpStatus: 200, verified: true },
      securityRiskScore: { source: 'GoPlus', fetchedAt: nowIso, httpStatus: 200, verified: true },
    },
    discoveryOrigin: 'DEXSCREENER_BOOST',
    ...overrides,
  };
}

test('unit-price ceiling is NOT a selection gate by default (audit C-1)', () => {
  const nowMs = Date.parse('2026-12-11T20:05:00.000Z');

  // Identical fundamentals; only the unit price differs. Default config must not discriminate on price.
  const overDollar = makeCandidate({ priceUsd: 1.45, secondaryPriceUsd: 1.46 });
  const subDollar = makeCandidate({ priceUsd: 0.42, secondaryPriceUsd: 0.425 });
  assert.equal(DEFAULT_SCAN_CONFIG.enforceUnitPriceCeiling, false);
  assert.equal(evaluateHardGates(overDollar, DEFAULT_SCAN_CONFIG, nowMs).status, 'QUALIFIED');
  assert.equal(evaluateHardGates(subDollar, DEFAULT_SCAN_CONFIG, nowMs).status, 'QUALIFIED');

  // Non-positive prices remain a hard failure regardless of the flag.
  const zeroPrice = makeCandidate({ priceUsd: 0, secondaryPriceUsd: null });
  const zeroRes = evaluateHardGates(zeroPrice, DEFAULT_SCAN_CONFIG, nowMs);
  assert.ok(zeroRes.disqualificationReasons.some((r) => r.startsWith('INVALID_PRICE:')));
});

test('legacy unit-price ceiling still works when explicitly enabled', () => {
  const nowMs = Date.parse('2026-12-11T20:05:00.000Z');
  const legacy = { ...DEFAULT_SCAN_CONFIG, enforceUnitPriceCeiling: true };
  const overDollar = makeCandidate({ priceUsd: 1.45, secondaryPriceUsd: 1.46 });
  const blocked = evaluateHardGates(overDollar, legacy, nowMs);
  assert.equal(blocked.status, 'DISQUALIFIED');
  assert.ok(blocked.disqualificationReasons.some((r) => r.startsWith('PRICE_CEILING:')));
  const subDollar = makeCandidate({ priceUsd: 0.42, secondaryPriceUsd: 0.425 });
  assert.equal(evaluateHardGates(subDollar, legacy, nowMs).status, 'QUALIFIED');
});

test('normalizeTaxToPercent converts GoPlus decimals accurately and tax gate enforces <= 5%', () => {
  assert.equal(normalizeTaxToPercent('0.05'), 5);
  assert.equal(normalizeTaxToPercent(0.06), 6);
  assert.equal(normalizeTaxToPercent('12'), 12);
  assert.equal(normalizeTaxToPercent(0), 0);
  assert.equal(normalizeTaxToPercent(null), null);
  assert.equal(normalizeTaxToPercent('not-a-number'), null);

  const nowMs = Date.parse('2026-12-11T20:05:00.000Z');
  const fivePctTax = makeCandidate({ buyTaxPct: 5, sellTaxPct: 5 });
  assert.equal(evaluateHardGates(fivePctTax, DEFAULT_SCAN_CONFIG, nowMs).status, 'QUALIFIED');

  const sixPctTax = makeCandidate({ buyTaxPct: 0, sellTaxPct: 6 });
  const taxBlocked = evaluateHardGates(sixPctTax, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(taxBlocked.status, 'DISQUALIFIED');
  assert.ok(taxBlocked.disqualificationReasons.some((r) => r.startsWith('EXCESSIVE_SELL_TAX:')));
});

test('Hard Gates mark >5% cross-source price discrepancy as CONFLICTED', () => {
  const nowMs = Date.parse('2026-12-11T20:05:00.000Z');
  const conflicted = makeCandidate({
    priceUsd: 0.5,
    secondaryPriceUsd: 0.58, // ~14.8% divergence (> 5% sniper gate)
    secondaryPriceSource: 'Bitget Spot V2',
  });
  const res = evaluateHardGates(conflicted, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(res.status, 'CONFLICTED');
  assert.ok(res.disqualificationReasons.some((r) => r.startsWith('PRICE_CONFLICT:')));
});

test('Hard Gates disqualify stale quotes past TTL and honeypot tokens', () => {
  const nowMs = Date.parse('2026-12-11T20:30:00.000Z'); // 30m after fetchedAt (> 15m TTL)
  const stale = makeCandidate({ fetchedAt: '2026-12-11T20:00:00.000Z' });
  const staleRes = evaluateHardGates(stale, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(staleRes.status, 'DISQUALIFIED');
  assert.ok(staleRes.disqualificationReasons.some((r) => r.startsWith('STALE_FEED:')));

  const honeypot = makeCandidate({
    fetchedAt: '2026-12-11T20:25:00.000Z',
    isHoneypot: true,
    securityRiskScore: 95,
  });
  const hpRes = evaluateHardGates(honeypot, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(hpRes.status, 'DISQUALIFIED');
  assert.ok(hpRes.disqualificationReasons.some((r) => r.startsWith('HONEYPOT_BLOCKED:')));
});

test('Anti-Chasing filter disqualifies extreme vertical blow-off spikes and 1h volume surges', () => {
  const nowMs = Date.parse('2026-12-11T20:02:00.000Z');
  const blowoff = makeCandidate({
    priceChange1hPct: 58,
    priceChange24hPct: 215,
    volume1hUsd: 8_000_000,
    volume24hUsd: 24_000_000, // 8x average hourly volume
    liquidityUsd: 2_000_000,
  });
  const res = evaluateHardGates(blowoff, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(res.status, 'DISQUALIFIED');
  assert.ok(res.antiFloodFlags.length >= 2);
  assert.ok(res.disqualificationReasons.some((r) => r.startsWith('ANTI_FLOOD_DISQUALIFIED:')));
});

test('computeLogReturnVolatility computes exact log-return sample std dev and fat-tail horizon sigma', () => {
  const closes = [0.20, 0.21, 0.205, 0.22, 0.218, 0.23, 0.225, 0.24];
  const vol = computeLogReturnVolatility(closes, {
    horizonHours: 24,
    fatTailMultiplier: 1.25,
    candleSource: 'Bitget Spot V2 1h',
  });
  assert.equal(vol.verified, true);
  assert.equal(vol.sampleCount, closes.length);

  // Manual exact calculation
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push(Math.log(closes[i] / closes[i - 1]));
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (returns.length - 1);
  const expectedStd = Math.sqrt(variance);
  const expectedScaledPct = expectedStd * Math.sqrt(24) * 1.25 * 100;

  assert.ok(Math.abs(vol.barLogStdDev - expectedStd) < 1e-5);
  assert.ok(Math.abs(vol.scaledVolatilityPct - expectedScaledPct) < 0.05);

  // Guard against short/invalid series (returns verified: false bounded fallback, never NaN)
  const shortVol = computeLogReturnVolatility([0.1, 0.2], { candleSource: 'Empty' });
  assert.equal(shortVol.verified, false);
  assert.ok(Number.isFinite(shortVol.scaledVolatilityPct));

  const badVol = computeLogReturnVolatility([0, -1, Number.NaN, 0.2], { candleSource: 'Bad' });
  assert.equal(badVol.verified, false);
  assert.ok(Number.isFinite(badVol.scaledVolatilityPct));
});

test('computeOlsLogRegression detects bullish trend & downtrend and anchors structural trade plan', () => {
  // Exponential uptrend: P_t = 0.20 * exp(0.015 * t)
  const upSeries = Array.from({ length: 24 }, (_, t) => 0.20 * Math.exp(0.015 * t));
  const entry = upSeries[upSeries.length - 1];
  const upReg = computeOlsLogRegression(upSeries, entry);
  assert.equal(upReg.verified, true);
  assert.equal(upReg.slopeDirection, 'BULLISH_TREND');
  assert.ok(Math.abs(upReg.slopeBeta - 0.015) < 1e-5);
  assert.ok(upReg.rSquared > 0.99);

  // Exponential downtrend
  const downSeries = Array.from({ length: 24 }, (_, t) => 0.50 * Math.exp(-0.02 * t));
  const downReg = computeOlsLogRegression(downSeries, downSeries[downSeries.length - 1]);
  assert.equal(downReg.verified, true);
  assert.equal(downReg.slopeDirection, 'DOWNTREND');
  assert.ok(downReg.slopeBeta < 0);

  // Structural trade plan uses volatility + OLS bounds and produces monotonic SL < Entry < TP1 < TP2 < TP3
  const vol = computeLogReturnVolatility(upSeries, {
    horizonHours: 24,
    fatTailMultiplier: 1.25,
    candleSource: 'Finnhub 1h',
  });
  const plan = computeStructuralTradePlan(entry, vol, upReg, undefined, DEFAULT_SCAN_CONFIG);
  assert.ok(plan.stopLossPrice < entry);
  assert.equal(plan.targetPrices.length, 3);
  assert.ok(plan.targetPrices[0].priceUsd > entry);
  assert.ok(plan.targetPrices[1].priceUsd > plan.targetPrices[0].priceUsd);
  assert.ok(plan.targetPrices[2].priceUsd > plan.targetPrices[1].priceUsd);
});

test('computeTradePlan derives exact fixed stop-loss and target multiples from entryPrice', () => {
  const plan = computeTradePlan(0.5, 0.12, [1.5, 2.5, 4]);
  assert.equal(plan.entryPrice, 0.5);
  assert.equal(plan.stopLossPrice, 0.44);
  assert.deepEqual(
    plan.targetPrices.map((t) => [t.multiplier, t.priceUsd]),
    [
      [1.5, 0.75],
      [2.5, 1.25],
      [4, 2],
    ]
  );
});

test('computePositionSizingAndKelly enforces risk formula, fractional Kelly cap, exposure cap, and Daily Drawdown Circuit Breaker', () => {
  // Base healthy case: Equity $10,000, MaxRisk 1.5% => RiskUSD = $150, entry 0.50, SL 0.45 (d_stop = 0.10) => PositionUSD_risk = $1,500
  // tp1 = 0.70 => b = (0.70 - 0.50) / (0.50 - 0.45) = 4.0; p = 0.45 => f* = 0.45 - 0.55/4 = 0.3125; f_safe (0.25x) = 0.078125 => Kelly cap = $781.25
  const sized = computePositionSizingAndKelly({
    equityUsd: 10_000,
    availableUsdtUsd: 10_000,
    maxRiskPct: 1.5,
    entryPrice: 0.5,
    stopLossPrice: 0.45,
    takeProfit1Price: 0.7,
    winProbability: 0.45,
    kellyFractionMultiplier: 0.25,
    useKellyCap: true,
    maxPositionUsd: 2_000,
    maxConcurrentExposureUsd: 4_000,
    currentOpenExposureUsd: 0,
    dailyRealizedPnlUsd: 0,
    dailyUnrealizedPnlUsd: 0,
    maxDailyDrawdownPct: 5.0,
  });

  assert.equal(sized.circuitBreakerTripped, false);
  assert.equal(sized.riskUsd, 150);
  assert.equal(sized.stopDistanceFrac, 0.1);
  assert.equal(sized.riskBoundedPositionUsd, 1500);
  assert.equal(sized.payoffRatioB, 4);
  assert.ok(Math.abs(sized.kellyCappedPositionUsd - 781.25) < 0.2);
  assert.ok(Math.abs(sized.finalPositionUsd - 781.25) < 0.2);
  assert.equal(sized.cappedBy, 'FRACTIONAL_KELLY');

  // Circuit breaker tripped when daily realized + unrealized loss >= 5% ($500 on $10,000)
  const halted = computePositionSizingAndKelly({
    equityUsd: 10_000,
    availableUsdtUsd: 10_000,
    maxRiskPct: 1.5,
    entryPrice: 0.5,
    stopLossPrice: 0.45,
    takeProfit1Price: 0.7,
    winProbability: 0.45,
    kellyFractionMultiplier: 0.25,
    useKellyCap: true,
    maxPositionUsd: 2_000,
    maxConcurrentExposureUsd: 4_000,
    currentOpenExposureUsd: 0,
    dailyRealizedPnlUsd: -350,
    dailyUnrealizedPnlUsd: -200, // -5.5% total drawdown
    maxDailyDrawdownPct: 5.0,
  });
  assert.equal(halted.circuitBreakerTripped, true);
  assert.equal(halted.finalPositionUsd, 0);
  assert.equal(halted.recommendedQty, 0);
  assert.equal(halted.cappedBy, 'DAILY_DRAWDOWN_BREAKER');

  // Negative Kelly edge forces 0 when Kelly cap is active
  const negEdge = computePositionSizingAndKelly({
    equityUsd: 10_000,
    availableUsdtUsd: 10_000,
    maxRiskPct: 1.5,
    entryPrice: 0.5,
    stopLossPrice: 0.45,
    takeProfit1Price: 0.55, // b = 1.0
    winProbability: 0.35, // f* = 0.35 - 0.65 = -0.30 -> f_safe = 0
    kellyFractionMultiplier: 0.25,
    useKellyCap: true,
    maxPositionUsd: 2_000,
    maxConcurrentExposureUsd: 4_000,
    currentOpenExposureUsd: 0,
    dailyRealizedPnlUsd: 0,
    dailyUnrealizedPnlUsd: 0,
    maxDailyDrawdownPct: 5.0,
  });
  assert.equal(negEdge.kellySafeFraction, 0);
  assert.equal(negEdge.finalPositionUsd, 0);
});

test('Universe-relative scoring rotates Rank #1 dynamically across market regimes (no permanent pinning)', () => {
  const nowMs = Date.parse('2026-12-11T20:02:00.000Z');

  const runA = applyCompositeRanking(
    evaluateAndScoreUniverse(
      [
        makeCandidate({
          tokenId: 'base_0xaaa',
          symbol: 'TOKENA',
          name: 'Token A',
          priceUsd: 0.32,
          secondaryPriceUsd: 0.322,
          liquidityUsd: 4_200_000,
          volume24hUsd: 14_000_000,
          marketCapUsd: 28_000_000,
          fdvUsd: 32_000_000,
          priceChange1hPct: 2.1,
          priceChange24hPct: 18.0,
        }),
        makeCandidate({
          tokenId: 'solana_0xbbb',
          symbol: 'TOKENB',
          name: 'Token B',
          chain: 'Solana',
          priceUsd: 0.64,
          secondaryPriceUsd: 0.642,
          liquidityUsd: 800_000,
          volume24hUsd: 450_000,
          marketCapUsd: 95_000_000,
          fdvUsd: 320_000_000,
          priceChange1hPct: -1.5,
          priceChange24hPct: -4.0,
        }),
      ],
      'run_regime_a',
      DEFAULT_SCAN_CONFIG,
      nowMs
    ),
    DEFAULT_SCAN_CONFIG
  );

  assert.equal(runA[0].symbol, 'TOKENA');
  assert.equal(runA[0].rank, 1);

  const runB = applyCompositeRanking(
    evaluateAndScoreUniverse(
      [
        makeCandidate({
          tokenId: 'base_0xaaa',
          symbol: 'TOKENA',
          name: 'Token A',
          priceUsd: 0.32,
          secondaryPriceUsd: 0.322,
          liquidityUsd: 900_000,
          volume24hUsd: 350_000,
          marketCapUsd: 120_000_000,
          fdvUsd: 450_000_000,
          priceChange1hPct: 24.0,
          priceChange24hPct: 75.0,
        }),
        makeCandidate({
          tokenId: 'solana_0xbbb',
          symbol: 'TOKENB',
          name: 'Token B',
          chain: 'Solana',
          priceUsd: 0.64,
          secondaryPriceUsd: 0.642,
          liquidityUsd: 6_500_000,
          volume24hUsd: 20_000_000,
          marketCapUsd: 35_000_000,
          fdvUsd: 40_000_000,
          priceChange1hPct: 3.0,
          priceChange24hPct: 21.0,
        }),
      ],
      'run_regime_b',
      DEFAULT_SCAN_CONFIG,
      nowMs
    ),
    DEFAULT_SCAN_CONFIG
  );

  assert.equal(runB[0].symbol, 'TOKENB');
  assert.equal(runB[0].rank, 1);
  assert.ok(runB[0].compositeScore > runB[1].compositeScore);
});

test('Clean 6-line Telegram sniper record and anti-hallucination validator enforce exact format and deep link', () => {
  const nowMs = Date.parse('2026-12-11T20:02:00.000Z');
  const [snap] = evaluateAndScoreUniverse(
    [
      makeCandidate({
        symbol: 'AERO',
        name: 'Aerodrome Finance',
        priceUsd: 0.68,
        secondaryPriceUsd: 0.685,
        quoteSymbol: 'USDC',
        verifiedExchangeListings: [],
      }),
    ],
    'run_guard_1',
    DEFAULT_SCAN_CONFIG,
    nowMs
  );

  const oid1 = buildDeterministicClientOid(snap.runId, snap.tokenId);
  const oid2 = buildDeterministicClientOid(snap.runId, snap.tokenId);
  assert.equal(oid1, oid2);
  assert.ok(oid1.startsWith('ggh_snipe_'));

  const exec = buildBitgetExecutionUrl(snap, 'https://dnn-golden-germ-hunter.vercel.app');
  assert.equal(exec.clientOid, oid1);
  assert.ok(exec.url.includes('?tab=bitget&'));
  assert.ok(exec.url.includes(`snipeRunId=${snap.runId}`));
  assert.ok(exec.url.includes(`clientOid=${oid1}`));

  const record = buildCleanTelegramSniperRecord(snap, DEFAULT_SCAN_CONFIG, 'https://dnn-golden-germ-hunter.vercel.app');
  const lines = record.text.split('\n');
  assert.equal(lines.length, 6);
  assert.ok(lines[0].startsWith('🎯 GOLDEN GERM SNIPER | $AERO (Base)'));
  assert.ok(lines[1].startsWith('• Price: $0.6800'));
  assert.ok(lines[2].startsWith('• Quant: Score'));
  assert.ok(lines[3].startsWith('• Risk & Targets: SL'));
  assert.ok(lines[4].startsWith('• Audit & Status: PASS'));
  assert.ok(lines[5].startsWith('⚡ Execute on Bitget: https://dnn-golden-germ-hunter.vercel.app/?tab=bitget'));

  // Hallucination stripping check
  const hallucinatedOutput = {
    narrativeThesis: 'Pair SMESH/WETH on Base with Bithumb listing confirmed Sept 2 (18 days away) targeting $0.1275.',
    verifiedCatalysts: [
      { claim: 'Sept 2 Mainnet v2 launch and Binance listing', source: 'Rumors', timeframe: '18 days' },
    ],
    riskFactors: [{ risk: '$VIRTUAL correlation risk', severity: 'MEDIUM' as const }],
    qualScore: 95,
    telegramSummary: 'BUY $SMESH at $1.50 targeting $0.1275 on Bithumb Pair: SMESH/WETH',
  };

  const result = validateGroundedNarrative(hallucinatedOutput, snap, 'gemini-4-hydrogen');
  assert.equal(result.validationPassed, false);
  assert.ok(result.strippedClaims.length >= 3);
  assert.ok(!result.narrative.telegramSummary.includes('SMESH'));
  assert.ok(!result.narrative.telegramSummary.includes('Sept 2'));
  assert.ok(!result.narrative.telegramSummary.includes('Bithumb'));
  assert.ok(result.narrative.telegramSummary.includes('🎯 GOLDEN GERM SNIPER | $AERO'));
  assert.equal(result.narrative.verifiedCatalysts[0].claim, UNVERIFIED_LABEL);
});

test('isSnapshotStale respects expiresAt TTL and buildAlertDedupKey is deterministic', () => {
  const exp = '2026-12-11T20:15:00.000Z';
  assert.equal(isSnapshotStale({ expiresAt: exp }, Date.parse('2026-12-11T20:14:59.000Z')), false);
  assert.equal(isSnapshotStale({ expiresAt: exp }, Date.parse('2026-12-11T20:15:01.000Z')), true);
  assert.equal(buildAlertDedupKey('run_123', 'base_0xabc', 'RANK_1'), 'run_123_base_0xabc_RANK_1');
});

test('Strict fail-closed GoPlus gate disqualifies FAILED and UNVERIFIED contract audits', () => {
  const nowMs = Date.parse('2026-12-11T20:05:00.000Z');
  const failedAudit = makeCandidate({ securityAuditStatus: 'FAILED', securityRiskScore: 100 });
  const failedRes = evaluateHardGates(failedAudit, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(failedRes.status, 'DISQUALIFIED');
  assert.ok(failedRes.disqualificationReasons.some((r) => r.includes('GOPLUS')));

  const unverifiedAudit = makeCandidate({ securityAuditStatus: 'UNVERIFIED', securityRiskScore: 10 });
  const unverifiedRes = evaluateHardGates(unverifiedAudit, DEFAULT_SCAN_CONFIG, nowMs);
  assert.equal(unverifiedRes.status, 'DISQUALIFIED');
  assert.ok(unverifiedRes.disqualificationReasons.some((r) => r.includes('GOPLUS')));
});

test('computePositionSizingAndKelly deducts round-trip feeAndSlippagePct from net payoff ratio', () => {
  const baseInput = {
    equityUsd: 10_000,
    availableUsdtUsd: 10_000,
    maxRiskPct: 1.5,
    entryPrice: 0.5,
    stopLossPrice: 0.45,
    takeProfit1Price: 0.65,
    winProbability: 0.5,
    kellyFractionMultiplier: 0.25,
    useKellyCap: true,
    maxPositionUsd: 5_000,
    maxConcurrentExposureUsd: 5_000,
    currentOpenExposureUsd: 0,
    dailyRealizedPnlUsd: 0,
    dailyUnrealizedPnlUsd: 0,
    maxDailyDrawdownPct: 5.0,
  };
  const zeroFee = computePositionSizingAndKelly({ ...baseInput, feeAndSlippagePct: 0 });
  const withFee = computePositionSizingAndKelly({ ...baseInput, feeAndSlippagePct: 0.5 });

  assert.ok(withFee.payoffRatioB < zeroFee.payoffRatioB);
  assert.ok(withFee.kellySafeFraction < zeroFee.kellySafeFraction);
  assert.ok(withFee.finalPositionUsd < zeroFee.finalPositionUsd);
});
