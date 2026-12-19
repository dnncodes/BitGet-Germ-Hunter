// src/engine/quantEngine.ts
// Pure, deterministic quantitative engine:
// - Sub-$1.00 Hard Fail-Closed Elimination Gates
// - Exact Tax Decimal-to-Percent Normalization
// - Log-Return Sample Standard Deviation (σ) with Horizon Scaling & Fat-Tail Buffer
// - OLS Log-Price Linear Regression (α, β, σ_e) & Volatility/Structure-Aware SL + Tiered TP1/TP2/TP3
// - Deterministic Position Sizing, Fractional Kelly Cap (κ=0.25) & Daily Drawdown Circuit Breaker
// - Universe-Relative Normalization (0-100 quantScore)

import {
  DEFAULT_SCAN_CONFIG,
  GermSnapshot,
  OlsRegressionTelemetry,
  QuantBreakdown,
  RawTokenCandidate,
  RiskSizingInput,
  RiskSizingOutput,
  ScanConfig,
  ScanRun,
  SlopeDirection,
  SnapshotStatus,
  TradePlan,
  VolatilityTelemetry,
} from './scanTypes';
import { buildDeterministicNarrative } from './groundedNarrative';
import { applyCompositeCompletenessCap } from './compositeCap';
export {
  applyCompositeCompletenessCap,
  INCOMPLETE_COMPOSITE_CAP,
  type CompletenessInput,
} from './compositeCap';

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function roundTo(val: number, decimals = 6): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function formatPriceUsd(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '$0.00';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(4)}`;
  if (price >= 0.01) return `$${price.toFixed(5)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toFixed(8)}`;
}

export function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

/**
 * Exact decimal-to-percent tax normalization.
 * GoPlus returns decimal ratios (e.g. "0.05" => 5%, "0.005" => 0.5%, "1" => 100%).
 * When `isDecimalRatio` is true (default for GoPlus), multiplies by 100.
 * When `isDecimalRatio` is false, treats value as already in percentage units.
 */
export function normalizeTaxToPercent(
  rawTax: number | string | null | undefined,
  isDecimalRatio = true
): number | null {
  if (rawTax === null || rawTax === undefined || rawTax === '') return null;
  const parsed = typeof rawTax === 'number' ? rawTax : parseFloat(String(rawTax).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const pct = isDecimalRatio ? (parsed <= 1 ? parsed * 100 : parsed) : parsed;
  return roundTo(clamp(pct, 0, 100), 2);
}

/**
 * Computes log-return sample standard deviation (s) from historical close bars
 * and scales volatility across `horizonHours` with an explicit fat-tail buffer:
 *   r_t = ln(P_t / P_{t-1})
 *   s = sqrt( (1 / (N - 1)) * sum((r_t - r_bar)^2) )
 *   sigma_h = s * sqrt(horizonHours) * fatTailMultiplier
 */
export function computeLogReturnVolatility(
  closes: number[] | undefined,
  options: {
    horizonHours?: number;
    fatTailMultiplier?: number;
    candleSource?: string;
    fallback1hPct?: number;
    fallback24hPct?: number;
  } = {}
): VolatilityTelemetry {
  const horizonHours = clamp(options.horizonHours ?? DEFAULT_SCAN_CONFIG.horizonHours, 1, 168);
  const fatTailMultiplier = clamp(
    options.fatTailMultiplier ?? DEFAULT_SCAN_CONFIG.fatTailBuffer,
    1.0,
    2.5
  );
  const cleanCloses = Array.isArray(closes)
    ? closes.filter((p) => Number.isFinite(p) && p > 0)
    : [];

  if (cleanCloses.length >= 4) {
    const logReturns: number[] = [];
    for (let i = 1; i < cleanCloses.length; i++) {
      const prev = cleanCloses[i - 1];
      const curr = cleanCloses[i];
      if (prev > 0 && curr > 0) {
        const r = Math.log(curr / prev);
        if (Number.isFinite(r)) logReturns.push(r);
      }
    }

    const n = logReturns.length;
    if (n >= 2) {
      const mean = logReturns.reduce((acc, r) => acc + r, 0) / n;
      const variance =
        logReturns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / (n - 1);
      const sampleStd = Math.sqrt(Math.max(0, variance));
      const scaledSigmaPct = clamp(
        sampleStd * Math.sqrt(horizonHours) * fatTailMultiplier * 100,
        0.5,
        250
      );

      return {
        sampleCount: cleanCloses.length,
        barLogStdDev: roundTo(sampleStd, 6),
        horizonHours,
        fatTailMultiplier,
        scaledVolatilityPct: roundTo(scaledSigmaPct, 2),
        candleSource: options.candleSource || 'Live 1h OHLCV',
        verified: true,
      };
    }
  }

  // Fallback bounded estimate when OHLCV bars are unavailable (explicitly flagged verified: false)
  const abs1h = Math.abs(Number.isFinite(options.fallback1hPct) ? options.fallback1hPct! : 0);
  const abs24h = Math.abs(Number.isFinite(options.fallback24hPct) ? options.fallback24hPct! : 0);
  const proxySigmaPct = clamp(
    Math.max(abs1h * Math.sqrt(horizonHours) * 0.45, abs24h * 0.65, 6.0) * fatTailMultiplier,
    4.0,
    180
  );

  return {
    sampleCount: cleanCloses.length,
    barLogStdDev: roundTo(proxySigmaPct / (100 * Math.sqrt(horizonHours) * fatTailMultiplier), 6),
    horizonHours,
    fatTailMultiplier,
    scaledVolatilityPct: roundTo(proxySigmaPct, 2),
    candleSource: options.candleSource || 'Unverified / Quote Delta Fallback',
    verified: false,
  };
}

/**
 * Fits Ordinary Least Squares (OLS) linear regression on log-prices y_t = ln(P_t)
 * across lookback index x_t in {0, 1, ..., n-1}:
 *   beta = sum((x_t - x_bar)(y_t - y_bar)) / sum((x_t - x_bar)^2)
 *   alpha = y_bar - beta * x_bar
 *   sigma_e = sqrt( sum((y_t - y_hat_t)^2) / (n - 2) )
 */
/**
 * Audit v3.2 P0-B: sizing gate on the volatility estimate. The proxy fallback (no or few bars) is
 * a bounded guess with a 7.5% floor, so it must never size an order. Requires verified bars and N >= 12.
 */
export const MIN_VERIFIED_VOL_BARS = 12;

export function gateSizingOnVolatility(vol: { verified: boolean; sampleCount: number }): {
  allowed: boolean;
  sizeMultiplier: 0 | 1;
  reason: string;
} {
  if (!vol.verified) {
    return { allowed: false, sizeMultiplier: 0, reason: 'UNVERIFIED sigma: no verified OHLCV bars, sizing blocked' };
  }
  if (vol.sampleCount < MIN_VERIFIED_VOL_BARS) {
    return {
      allowed: false,
      sizeMultiplier: 0,
      reason: `UNVERIFIED sigma: N=${vol.sampleCount} < ${MIN_VERIFIED_VOL_BARS} bars, sizing blocked`,
    };
  }
  return { allowed: true, sizeMultiplier: 1, reason: 'verified sigma' };
}

export function computeOlsLogRegression(
  closes: number[] | undefined,
  currentPrice: number
): OlsRegressionTelemetry {
  const cleanCloses = Array.isArray(closes)
    ? closes.filter((p) => Number.isFinite(p) && p > 0)
    : [];
  const n = cleanCloses.length;

  if (n < 4) {
    return {
      sampleCount: n,
      interceptAlpha: 0,
      slopeBeta: 0,
      slopePctPerBar: 0,
      residualStdError: 0,
      rSquared: 0,
      slopeDirection: 'UNVERIFIED',
      lowerBandPrice: null,
      upperBandPrice: null,
      verified: false,
    };
  }

  const ys = cleanCloses.map((p) => Math.log(p));
  const xMean = (n - 1) / 2;
  const yMean = ys.reduce((acc, y) => acc + y, 0) / n;

  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - xMean;
    const dy = ys[i] - yMean;
    sxx += dx * dx;
    sxy += dx * dy;
  }

  const beta = sxx > 0 ? sxy / sxx : 0;
  const alpha = yMean - beta * xMean;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const yHat = alpha + beta * i;
    const resid = ys[i] - yHat;
    ssRes += resid * resid;
    ssTot += Math.pow(ys[i] - yMean, 2);
  }

  const residualStdError = n > 2 ? Math.sqrt(Math.max(0, ssRes / (n - 2))) : 0;
  const rSquared = ssTot > 1e-12 ? clamp(1 - ssRes / ssTot, 0, 1) : 0;
  const slopePctPerBar = (Math.exp(beta) - 1) * 100;

  const yHatLast = alpha + beta * (n - 1);
  const precision = currentPrice >= 1 ? 4 : currentPrice >= 0.01 ? 5 : 8;
  const lowerBandRaw = Math.exp(yHatLast - 1.5 * Math.max(residualStdError, 0.015));
  const upperBandRaw = Math.exp(yHatLast + 2.0 * Math.max(residualStdError, 0.02));

  let slopeDirection: SlopeDirection = 'FLAT_CONSOLIDATION';
  if (beta > 0.0005 && beta <= 0.008 && residualStdError <= 0.045) {
    slopeDirection = 'BULLISH_COIL';
  } else if (beta > 0.0015) {
    slopeDirection = 'BULLISH_TREND';
  } else if (beta < -0.0015) {
    slopeDirection = 'DOWNTREND';
  }

  return {
    sampleCount: n,
    interceptAlpha: roundTo(alpha, 6),
    slopeBeta: roundTo(beta, 6),
    slopePctPerBar: roundTo(slopePctPerBar, 3),
    residualStdError: roundTo(residualStdError, 5),
    rSquared: roundTo(rSquared, 3),
    slopeDirection,
    lowerBandPrice: Number.isFinite(lowerBandRaw) && lowerBandRaw > 0 ? roundTo(lowerBandRaw, precision) : null,
    upperBandPrice: Number.isFinite(upperBandRaw) && upperBandRaw > 0 ? roundTo(upperBandRaw, precision) : null,
    verified: true,
  };
}

/**
 * Exact deterministic trade levels computed exclusively from verified entryPrice (fixed-multiple helper).
 */
export function computeTradePlan(
  entryPrice: number,
  stopLossPct: number = DEFAULT_SCAN_CONFIG.stopLossPct,
  targetMultipliers: number[] = DEFAULT_SCAN_CONFIG.targetMultipliers
): TradePlan {
  const safePrice = Number.isFinite(entryPrice) && entryPrice > 0 ? entryPrice : 0;
  const safeStopPct = clamp(stopLossPct, 0.02, 0.5);
  const precision = safePrice >= 1 ? 4 : safePrice >= 0.01 ? 5 : 8;

  const stopLossPrice = roundTo(safePrice * (1 - safeStopPct), precision);
  const targetPrices = targetMultipliers.map((m, idx) => ({
    label: `TP${idx + 1}`,
    multiplier: m,
    priceUsd: roundTo(safePrice * m, precision),
  }));

  return {
    entryPrice: roundTo(safePrice, precision),
    stopLossPct: safeStopPct,
    stopLossPrice,
    stopLossMethod: 'MAX_STOP_CAP',
    targetMultipliers: [...targetMultipliers],
    targetPrices,
  };
}

/**
 * Volatility + OLS regression structure-aware Stop-Loss and tiered Take-Profit levels:
 *   SL = tighter of hard maxStopPct and structural volatility invalidation:
 *        min(maxStopPct, max(0.035, k_sl * sigma_period)) blended with OLS lower band / swing low.
 *   TP1 / TP2 / TP3 = tiered extensions anchored to risk multiples and upper regression + sigma extensions.
 */
export function computeStructuralTradePlan(
  entryPrice: number,
  volatility: VolatilityTelemetry,
  regression: OlsRegressionTelemetry,
  recentLows: number[] | undefined,
  config: ScanConfig = DEFAULT_SCAN_CONFIG
): TradePlan {
  const safePrice = Number.isFinite(entryPrice) && entryPrice > 0 ? entryPrice : 0;
  if (safePrice <= 0) {
    return computeTradePlan(0, config.stopLossPct, config.targetMultipliers);
  }

  const precision = safePrice >= 1 ? 4 : safePrice >= 0.01 ? 5 : 8;
  const maxStopCap = clamp(config.stopLossPct, 0.03, 0.35);
  // P0 (audit): an unverified fallback volatility must never tighten the stop or shape targets.
  const sigmaPeriodFrac = volatility.verified
    ? clamp(volatility.scaledVolatilityPct / 100, 0.02, 1.5)
    : 0;
  const volStopFrac = volatility.verified
    ? clamp(config.stopSigmaMultiplier * sigmaPeriodFrac * 0.5, 0.035, maxStopCap)
    : maxStopCap;

  // Structural support distance from OLS lower channel band and recent swing low
  const candidatesStopFracs: number[] = [volStopFrac];

  if (regression.verified && regression.lowerBandPrice && regression.lowerBandPrice < safePrice) {
    const regBandDist = (safePrice - regression.lowerBandPrice) / safePrice;
    if (regBandDist >= 0.03 && regBandDist <= maxStopCap) {
      candidatesStopFracs.push(regBandDist);
    }
  }

  if (Array.isArray(recentLows) && recentLows.length >= 4) {
    const validLows = recentLows.slice(-12).filter((l) => Number.isFinite(l) && l > 0 && l < safePrice);
    if (validLows.length > 0) {
      const swingLow = Math.min(...validLows);
      const swingDist = (safePrice - swingLow * 0.992) / safePrice; // 0.8% buffer under swing low
      if (swingDist >= 0.035 && swingDist <= maxStopCap) {
        candidatesStopFracs.push(swingDist);
      }
    }
  }

  // Tighter of hard max loss cap or structural volatility invalidation
  const chosenStopFrac = roundTo(
    clamp(Math.min(maxStopCap, ...candidatesStopFracs), 0.035, maxStopCap),
    4
  );
  const stopLossMethod: TradePlan['stopLossMethod'] =
    chosenStopFrac < maxStopCap - 0.002 ? 'VOLATILITY_REGRESSION' : 'MAX_STOP_CAP';
  const stopLossPrice = roundTo(safePrice * (1 - chosenStopFrac), precision);

  // Tiered Take-Profit targets (TP1 scalp/derisk, TP2 structural swing, TP3 asymmetric runner)
  const regUpperMult =
    regression.verified && regression.upperBandPrice && regression.upperBandPrice > safePrice
      ? regression.upperBandPrice / safePrice
      : 1 + sigmaPeriodFrac * 1.25;

  const tp1Mult = roundTo(
    clamp(Math.max(1 + chosenStopFrac * 2.0, regUpperMult, 1.25), 1.2, 2.2),
    2
  );
  const tp2Mult = roundTo(
    clamp(Math.max(tp1Mult * 1.45, 1 + chosenStopFrac * 4.5, 2.0), tp1Mult + 0.3, 5.0),
    2
  );
  const tp3Mult = roundTo(
    clamp(Math.max(tp2Mult * 1.75, 1 + chosenStopFrac * 8.0, 3.5), tp2Mult + 0.8, 10.0),
    2
  );

  const targetPrices = [
    {
      label: 'TP1',
      multiplier: tp1Mult,
      priceUsd: roundTo(safePrice * tp1Mult, precision),
      rationale: 'OLS upper channel / 2R derisk',
    },
    {
      label: 'TP2',
      multiplier: tp2Mult,
      priceUsd: roundTo(safePrice * tp2Mult, precision),
      rationale: 'Sigma expansion / primary swing',
    },
    {
      label: 'TP3',
      multiplier: tp3Mult,
      priceUsd: roundTo(safePrice * tp3Mult, precision),
      rationale: 'Asymmetric sub-$1 runner',
    },
  ];

  return {
    entryPrice: roundTo(safePrice, precision),
    stopLossPct: chosenStopFrac,
    stopLossPrice,
    stopLossMethod,
    targetMultipliers: [tp1Mult, tp2Mult, tp3Mult],
    targetPrices,
  };
}

/**
 * Deterministic Risk-Bounded Position Sizing, Fractional Kelly Cap (kappa = 0.25 default),
 * Hard Exposure Caps, and Daily Realized + Unrealized Drawdown Circuit Breaker.
 */
export function computePositionSizingAndKelly(input: RiskSizingInput): RiskSizingOutput {
  const equityUsd = Number.isFinite(input.equityUsd) && input.equityUsd > 0 ? input.equityUsd : 0;
  const availableUsdtUsd =
    Number.isFinite(input.availableUsdtUsd) && input.availableUsdtUsd >= 0
      ? input.availableUsdtUsd
      : 0;
  const maxRiskPct = clamp(input.maxRiskPct, 0.1, 10);
  const entryPrice = Number.isFinite(input.entryPrice) && input.entryPrice > 0 ? input.entryPrice : 0;
  const stopLossPrice =
    Number.isFinite(input.stopLossPrice) && input.stopLossPrice > 0 ? input.stopLossPrice : 0;

  const dailyRealized = Number.isFinite(input.dailyRealizedPnlUsd) ? input.dailyRealizedPnlUsd : 0;
  const dailyUnrealized = Number.isFinite(input.dailyUnrealizedPnlUsd)
    ? input.dailyUnrealizedPnlUsd
    : 0;
  const dailyNetPnlUsd = roundTo(dailyRealized + dailyUnrealized, 2);
  const dailyDrawdownPct =
    equityUsd > 0 && dailyNetPnlUsd < 0
      ? roundTo((Math.abs(dailyNetPnlUsd) / equityUsd) * 100, 2)
      : 0;
  const maxDailyDrawdownPct = clamp(input.maxDailyDrawdownPct, 0.5, 50);
  const circuitBreakerTripped = dailyDrawdownPct >= maxDailyDrawdownPct;

  const stopDistanceFrac =
    entryPrice > 0 && stopLossPrice > 0 && stopLossPrice < entryPrice
      ? Math.abs(entryPrice - stopLossPrice) / entryPrice
      : 0;

  if (equityUsd <= 0 || entryPrice <= 0 || stopDistanceFrac <= 1e-6) {
    return {
      riskUsd: 0,
      stopDistanceFrac: 0,
      payoffRatioB: 0,
      riskBoundedPositionUsd: 0,
      kellyFullFraction: 0,
      kellySafeFraction: 0,
      kellyCappedPositionUsd: 0,
      remainingExposureHeadroomUsd: 0,
      finalPositionUsd: 0,
      recommendedQty: 0,
      dailyNetPnlUsd,
      dailyDrawdownPct,
      circuitBreakerTripped,
      cappedBy: circuitBreakerTripped ? 'DAILY_DRAWDOWN_BREAKER' : 'INVALID_INPUTS',
    };
  }

  // RiskUSD = EquityUSD * (MaxRiskPct / 100)
  const riskUsd = roundTo(equityUsd * (maxRiskPct / 100), 2);
  // PositionUSD_risk = RiskUSD / d_stop
  const riskBoundedPositionUsd = roundTo(riskUsd / stopDistanceFrac, 2);

  // Payoff ratio b = AvgWinUSD / AvgLossUSD (derived from TP1/SL if not explicitly passed, net of optional fee/slippage)
  const feeSlipFrac = clamp(Number(input.feeAndSlippagePct || 0) / 100, 0, 0.15);
  let payoffRatioB =
    typeof input.payoffRatio === 'number' && Number.isFinite(input.payoffRatio) && input.payoffRatio > 0
      ? input.payoffRatio
      : 2.0;
  if (
    (!input.payoffRatio || !Number.isFinite(input.payoffRatio)) &&
    typeof input.takeProfit1Price === 'number' &&
    input.takeProfit1Price > entryPrice
  ) {
    const grossRewardFrac = (input.takeProfit1Price - entryPrice) / entryPrice;
    const netRewardFrac = Math.max(0.0001, grossRewardFrac - feeSlipFrac);
    const netStopFrac = stopDistanceFrac + feeSlipFrac;
    if (netRewardFrac > 0 && netStopFrac > 0) payoffRatioB = netRewardFrac / netStopFrac;
  }
  payoffRatioB = roundTo(clamp(payoffRatioB, 0.25, 25), 3);

  // Fractional Kelly: f* = p - (1 - p) / b ; f_safe = max(0, kappa * f*)
  const p = clamp(input.winProbability, 0.01, 0.99);
  const kappa = clamp(input.kellyFractionMultiplier, 0.05, 1.0);
  const rawKellyFull = p - (1 - p) / payoffRatioB;
  const rawKellySafe = Math.max(0, kappa * rawKellyFull);
  const kellyFullFraction = roundTo(rawKellyFull, 4);
  const kellySafeFraction = roundTo(rawKellySafe, 4);
  const kellyCappedPositionUsd = roundTo(equityUsd * rawKellySafe, 2);

  const maxPositionUsd = Math.max(0, Number.isFinite(input.maxPositionUsd) ? input.maxPositionUsd : equityUsd);
  const maxConcurrent = Math.max(
    0,
    Number.isFinite(input.maxConcurrentExposureUsd) ? input.maxConcurrentExposureUsd : equityUsd
  );
  const openExposure = Math.max(
    0,
    Number.isFinite(input.currentOpenExposureUsd) ? input.currentOpenExposureUsd : 0
  );
  const remainingExposureHeadroomUsd = roundTo(Math.max(0, maxConcurrent - openExposure), 2);

  if (circuitBreakerTripped) {
    return {
      riskUsd,
      stopDistanceFrac: roundTo(stopDistanceFrac, 4),
      payoffRatioB,
      riskBoundedPositionUsd,
      kellyFullFraction,
      kellySafeFraction,
      kellyCappedPositionUsd,
      remainingExposureHeadroomUsd,
      finalPositionUsd: 0,
      recommendedQty: 0,
      dailyNetPnlUsd,
      dailyDrawdownPct,
      circuitBreakerTripped: true,
      cappedBy: 'DAILY_DRAWDOWN_BREAKER',
    };
  }

  let finalPositionUsd = riskBoundedPositionUsd;
  let cappedBy: RiskSizingOutput['cappedBy'] = 'RISK_BUDGET';

  if (input.useKellyCap && kellyCappedPositionUsd < finalPositionUsd) {
    finalPositionUsd = kellyCappedPositionUsd;
    cappedBy = 'FRACTIONAL_KELLY';
  }
  if (maxPositionUsd < finalPositionUsd) {
    finalPositionUsd = maxPositionUsd;
    cappedBy = 'MAX_POSITION_USD';
  }
  if (remainingExposureHeadroomUsd < finalPositionUsd) {
    finalPositionUsd = remainingExposureHeadroomUsd;
    cappedBy = 'CONCURRENT_EXPOSURE';
  }
  if (availableUsdtUsd < finalPositionUsd) {
    finalPositionUsd = availableUsdtUsd;
    cappedBy = 'AVAILABLE_USDT';
  }

  finalPositionUsd = roundTo(Math.max(0, finalPositionUsd), 2);
  const recommendedQty = entryPrice > 0 ? roundTo(finalPositionUsd / entryPrice, 4) : 0;

  return {
    riskUsd,
    stopDistanceFrac: roundTo(stopDistanceFrac, 4),
    payoffRatioB,
    riskBoundedPositionUsd,
    kellyFullFraction,
    kellySafeFraction,
    kellyCappedPositionUsd,
    remainingExposureHeadroomUsd,
    finalPositionUsd,
    recommendedQty,
    dailyNetPnlUsd,
    dailyDrawdownPct,
    circuitBreakerTripped: false,
    cappedBy,
  };
}

export function computeCrossSourceDivergencePct(
  primaryPrice: number,
  secondaryPrice: number | null | undefined
): number | null {
  if (
    !Number.isFinite(primaryPrice) ||
    primaryPrice <= 0 ||
    secondaryPrice === null ||
    secondaryPrice === undefined ||
    !Number.isFinite(secondaryPrice) ||
    secondaryPrice <= 0
  ) {
    return null;
  }
  const mid = (primaryPrice + secondaryPrice) / 2;
  if (mid <= 0) return null;
  return roundTo((Math.abs(primaryPrice - secondaryPrice) / mid) * 100, 2);
}

export interface HardGateResult {
  status: SnapshotStatus;
  disqualificationReasons: string[];
  antiFloodFlags: string[];
  sourceDivergencePct: number | null;
  volume1hSurgeRatio: number | null;
  overextensionPenalty: number;
}

/** Observed non-target assets from live feeds (audit 2026-12-19). Keys are lowercase contract addresses. */
export const EXCLUDED_ASSET_CONTRACTS: Readonly<Record<string, string>> = {
  '0xb20000000000000000000078ee7ce2fe4908108c': 'TOKENIZED_EQUITY (NVDAC, Base)',
  '0x72dfb2e44f59c5ad2bafe84314e5b99a7cd5075e': 'WRAPPED_BTC (CIRBTC, Ethereum)',
  '0x004b506865409877c9fa29bfb1eba929984b9bbc': 'STABLECOIN (USDG, Arbitrum)',
};

/**
 * Evaluates all 5 deterministic Sub-$1.00 Hard Fail-Closed Sniper Gates BEFORE quantitative scoring.
 */
export function evaluateHardGates(
  candidate: RawTokenCandidate,
  config: ScanConfig = DEFAULT_SCAN_CONFIG,
  nowMs: number = Date.now()
): HardGateResult {
  const disqualificationReasons: string[] = [];
  const antiFloodFlags: string[] = [];
  let isConflicted = false;
  let isWatchOnly = false;
  let overextensionPenalty = 0;

  // 0. Asset-class denylist (audit P0): tokenized equities, wrapped BTC and stablecoins are not
  // sniper targets even when their price happens to sit under $1.00. Keyed by contract address
  // (lowercase); this is an observed-case list, not a full classifier.
  const excludedAssetClass = EXCLUDED_ASSET_CONTRACTS[candidate.contractAddress.toLowerCase()];
  if (excludedAssetClass) {
    disqualificationReasons.push(
      `ASSET_CLASS_EXCLUDED: ${excludedAssetClass} is outside the crypto sniper universe`
    );
  }

  // 1. Freshness TTL & Sub-$1.00 Price Ceiling Gate
  const fetchedMs = Date.parse(candidate.fetchedAt);
  const ttlMs = config.ttlMinutes * 60 * 1000;
  if (!Number.isFinite(fetchedMs) || nowMs - fetchedMs > ttlMs) {
    disqualificationReasons.push(
      `STALE_FEED: Quote age exceeds ${config.ttlMinutes}m TTL window`
    );
  }
  if (!Number.isFinite(candidate.priceUsd) || candidate.priceUsd <= 0) {
    disqualificationReasons.push('INVALID_PRICE: Missing or non-positive live USD spot price');
  } else if (candidate.priceUsd > config.maxPriceUsd) {
    disqualificationReasons.push(
      `PRICE_CEILING: Price ${formatPriceUsd(candidate.priceUsd)} exceeds $${config.maxPriceUsd.toFixed(2)} sniper ceiling`
    );
  }

  // 2. Contract & Cross-Venue Integrity (Honeypot, Tax <= 5%, CEX/DEX Divergence <= 5%)
  const sourceDivergencePct = computeCrossSourceDivergencePct(
    candidate.priceUsd,
    candidate.secondaryPriceUsd
  );
  if (
    sourceDivergencePct !== null &&
    sourceDivergencePct > config.maxSourceDivergencePct &&
    !candidate.verifiedLiquiditySplit
  ) {
    isConflicted = true;
    disqualificationReasons.push(
      `PRICE_CONFLICT: Primary vs ${candidate.secondaryPriceSource || 'Bitget/secondary'} diverged by ${sourceDivergencePct.toFixed(1)}% (> ${config.maxSourceDivergencePct}% ceiling)`
    );
  }

  const requireGoPlus = config.requireGoPlusVerified !== false;
  if (candidate.securityAuditStatus === 'FAILED') {
    disqualificationReasons.push(
      'GOPLUS_AUDIT_FAILED: GoPlus Security audit request failed or errored (fail-closed block)'
    );
  } else if (
    requireGoPlus &&
    (candidate.securityAuditStatus === 'UNVERIFIED' ||
      (candidate.securityAuditStatus === undefined &&
        (candidate.isHoneypot === null || candidate.isHoneypot === undefined)))
  ) {
    disqualificationReasons.push(
      'GOPLUS_AUDIT_REQUIRED: Verified GoPlus Security contract audit missing or incomplete (fail-closed block)'
    );
  }

  if (candidate.isHoneypot === true) {
    disqualificationReasons.push('HONEYPOT_BLOCKED: Security scanner flagged honeypot/un-sellable bytecode');
  }
  if (candidate.securityRiskScore >= config.maxSecurityRiskScore) {
    disqualificationReasons.push(
      `SECURITY_RISK: Contract risk score ${candidate.securityRiskScore}/100 exceeds ${config.maxSecurityRiskScore} ceiling`
    );
  }
  if (typeof candidate.buyTaxPct === 'number' && candidate.buyTaxPct > config.maxTaxPct) {
    disqualificationReasons.push(
      `EXCESSIVE_BUY_TAX: ${candidate.buyTaxPct.toFixed(1)}% buy tax (> ${config.maxTaxPct}% ceiling)`
    );
  }
  if (typeof candidate.sellTaxPct === 'number' && candidate.sellTaxPct > config.maxTaxPct) {
    disqualificationReasons.push(
      `EXCESSIVE_SELL_TAX: ${candidate.sellTaxPct.toFixed(1)}% sell tax (> ${config.maxTaxPct}% ceiling)`
    );
  }
  if (
    candidate.holderConcentrationPct !== null &&
    candidate.holderConcentrationPct !== undefined &&
    candidate.holderConcentrationPct > config.maxTop10HolderPct
  ) {
    disqualificationReasons.push(
      `HOLDER_CONCENTRATION: Top-10 holders own ${candidate.holderConcentrationPct.toFixed(1)}% (> ${config.maxTop10HolderPct}% limit)`
    );
  }
  if (
    candidate.unlockRiskScore !== null &&
    candidate.unlockRiskScore !== undefined &&
    candidate.unlockRiskScore > config.maxUnlockRiskScore
  ) {
    disqualificationReasons.push(
      `UNLOCK_DILUTION: Near-term unlock risk ${candidate.unlockRiskScore}/100 exceeds ${config.maxUnlockRiskScore}`
    );
  }

  // 3. Liquidity Floor ($250K+) & Healthy Vol/Liq Sniper Bounds
  const vlv = candidate.liquidityUsd > 0 ? candidate.volume24hUsd / candidate.liquidityUsd : 0;
  if (candidate.liquidityUsd < config.minLiquidityUsd) {
    if (candidate.liquidityUsd >= config.minLiquidityUsd * 0.65) {
      isWatchOnly = true;
      disqualificationReasons.push(
        `LIQUIDITY_WATCH: Pooled liquidity ${formatCompactUsd(candidate.liquidityUsd)} below ${formatCompactUsd(config.minLiquidityUsd)} floor`
      );
    } else {
      disqualificationReasons.push(
        `LIQUIDITY_FLOOR: Pooled liquidity ${formatCompactUsd(candidate.liquidityUsd)} below ${formatCompactUsd(config.minLiquidityUsd)} minimum`
      );
    }
  } else if (vlv < config.minVlvRatio) {
    isWatchOnly = true;
    disqualificationReasons.push(
      `LOW_TURNOVER_WATCH: Vol/Liq ratio ${vlv.toFixed(2)}x below ${config.minVlvRatio}x organic turnover floor`
    );
  }

  // 4. Market Cap ($2M-$150M) & FDV Dilution Overhang Gate
  if (candidate.marketCapUsd > 0 && candidate.marketCapUsd < config.minMarketCapUsd) {
    if (candidate.marketCapUsd >= config.minMarketCapUsd * 0.6) {
      isWatchOnly = true;
      disqualificationReasons.push(
        `MCAP_EARLY_WATCH: Market cap ${formatCompactUsd(candidate.marketCapUsd)} below ${formatCompactUsd(config.minMarketCapUsd)} lower bound`
      );
    } else {
      disqualificationReasons.push(
        `MCAP_FLOOR: Market cap ${formatCompactUsd(candidate.marketCapUsd)} below ${formatCompactUsd(config.minMarketCapUsd)} floor`
      );
    }
  } else if (candidate.marketCapUsd > config.maxMarketCapUsd) {
    disqualificationReasons.push(
      `MCAP_CEILING: Market cap ${formatCompactUsd(candidate.marketCapUsd)} exceeds ${formatCompactUsd(config.maxMarketCapUsd)} ceiling`
    );
  } else if (candidate.marketCapUsd <= 0) {
    isWatchOnly = true;
    disqualificationReasons.push('MCAP_UNVERIFIED: Market cap missing from primary quote');
  }

  const fdvToMcap =
    candidate.marketCapUsd > 0 && candidate.fdvUsd > 0
      ? candidate.fdvUsd / candidate.marketCapUsd
      : 1;
  if (fdvToMcap > config.maxFdvToMcapRatio) {
    disqualificationReasons.push(
      `FDV_OVERHANG: FDV/MCap ratio ${fdvToMcap.toFixed(2)}x exceeds ${config.maxFdvToMcapRatio.toFixed(1)}x dilution ceiling`
    );
  }

  // 5. Anti-Chasing / Anti-Blowoff Filter (1h/24h velocity + 1h volume surge spike)
  const avgHourlyVol = candidate.volume24hUsd > 0 ? candidate.volume24hUsd / 24 : 0;
  const volume1hSurgeRatio =
    typeof candidate.volume1hUsd === 'number' &&
    Number.isFinite(candidate.volume1hUsd) &&
    candidate.volume1hUsd > 0 &&
    avgHourlyVol > 0
      ? roundTo(candidate.volume1hUsd / avgHourlyVol, 2)
      : null;

  if (candidate.priceChange1hPct > config.max1hSpikePct) {
    antiFloodFlags.push(
      `1H_VERTICAL_SPIKE: +${candidate.priceChange1hPct.toFixed(1)}% in 1h (> +${config.max1hSpikePct}% anti-chase limit)`
    );
    overextensionPenalty += 22;
  } else if (candidate.priceChange1hPct > config.max1hSpikePct * 0.6) {
    antiFloodFlags.push(
      `1H_ELEVATED_EXTENSION: +${candidate.priceChange1hPct.toFixed(1)}% in 1h`
    );
    overextensionPenalty += 10;
  }

  if (candidate.priceChange24hPct > config.max24hSpikePct) {
    antiFloodFlags.push(
      `24H_BLOWOFF_SPIKE: +${candidate.priceChange24hPct.toFixed(1)}% in 24h (> +${config.max24hSpikePct}% ceiling)`
    );
    overextensionPenalty += 25;
  } else if (candidate.priceChange24hPct > config.max24hSpikePct * 0.65) {
    antiFloodFlags.push(
      `24H_EXTENDED_RUN: +${candidate.priceChange24hPct.toFixed(1)}% in 24h`
    );
    overextensionPenalty += 12;
  }

  if (
    volume1hSurgeRatio !== null &&
    volume1hSurgeRatio > config.max1hVolumeSurgeRatio &&
    candidate.priceChange1hPct > 12
  ) {
    antiFloodFlags.push(
      `1H_EXHAUSTION_SURGE: 1h vol ${volume1hSurgeRatio.toFixed(1)}x hourly avg with +${candidate.priceChange1hPct.toFixed(1)}% wick`
    );
    overextensionPenalty += 16;
  }

  if (vlv > config.maxVlvBlowoffRatio && candidate.priceChange24hPct > 40) {
    antiFloodFlags.push(
      `VOLUME_FLOOD_CHURN: Vol/Liq ratio ${vlv.toFixed(1)}x with +${candidate.priceChange24hPct.toFixed(1)}% 24h move`
    );
    overextensionPenalty += 15;
  }

  const severeFloodBlowoff =
    (candidate.priceChange1hPct > config.max1hSpikePct &&
      candidate.priceChange24hPct > config.max24hSpikePct * 0.7) ||
    candidate.priceChange24hPct > config.max24hSpikePct * 1.45 ||
    (volume1hSurgeRatio !== null &&
      volume1hSurgeRatio > config.max1hVolumeSurgeRatio * 1.35 &&
      candidate.priceChange1hPct > config.max1hSpikePct * 0.85);

  if (severeFloodBlowoff) {
    disqualificationReasons.push(
      `ANTI_FLOOD_DISQUALIFIED: Extreme vertical blow-off detected (${antiFloodFlags.join('; ')})`
    );
  }

  // Determine final fail-closed status
  let status: SnapshotStatus = 'QUALIFIED';
  if (isConflicted) {
    status = 'CONFLICTED';
  } else if (disqualificationReasons.length > 0) {
    const onlySoftWatch =
      isWatchOnly &&
      disqualificationReasons.every(
        (r) =>
          r.startsWith('LIQUIDITY_WATCH:') ||
          r.startsWith('LOW_TURNOVER_WATCH:') ||
          r.startsWith('MCAP_EARLY_WATCH:') ||
          r.startsWith('MCAP_UNVERIFIED:')
      );
    status = onlySoftWatch ? 'WATCH' : 'DISQUALIFIED';
  } else if (antiFloodFlags.length >= 2) {
    status = 'WATCH';
    disqualificationReasons.push(
      `ANTI_FLOOD_WATCH: Routed to WATCH due to short-term extension (${antiFloodFlags.length} warnings)`
    );
  }

  return {
    status,
    disqualificationReasons,
    antiFloodFlags,
    sourceDivergencePct,
    volume1hSurgeRatio,
    overextensionPenalty: clamp(overextensionPenalty, 0, 45),
  };
}

export function normalizeInUniverse(
  value: number,
  universeValues: number[],
  fallbackScore = 50
): number {
  const finite = universeValues.filter((v) => Number.isFinite(v));
  if (finite.length <= 1) return clamp(fallbackScore, 0, 100);
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  if (max - min < 1e-9) return clamp(fallbackScore, 0, 100);
  return clamp(((value - min) / (max - min)) * 100, 0, 100);
}

function extractRawFactorMetrics(
  candidate: RawTokenCandidate,
  overextensionPenalty: number,
  regression: OlsRegressionTelemetry
) {
  const safeLiq = Math.max(1, candidate.liquidityUsd);
  const safeMcap = Math.max(1, candidate.marketCapUsd || candidate.fdvUsd || safeLiq * 2);
  const safeFdv = Math.max(safeMcap, candidate.fdvUsd || safeMcap);

  // 1. Liquidity & Tradability Depth
  const verifiedSourceCount = Object.values(candidate.provenance).filter((p) => p.verified).length;
  const bitgetBonus = candidate.verifiedExchangeListings?.includes('Bitget') ? 0.14 : 0;
  const rawLiquidityDepth =
    Math.log10(safeLiq) + Math.min(verifiedSourceCount, 5) * 0.08 + bitgetBonus;

  // 2. Volume-to-Liquidity & Accumulation Momentum
  const vlv = candidate.volume24hUsd / safeLiq;
  let vlvShape = 0;
  if (vlv <= 0) {
    vlvShape = 0;
  } else if (vlv < 1.2) {
    vlvShape = (vlv / 1.2) * 75;
  } else if (vlv <= 5.5) {
    vlvShape = 75 + ((vlv - 1.2) / 4.3) * 25;
  } else if (vlv <= 12) {
    vlvShape = Math.max(20, 100 - ((vlv - 5.5) / 6.5) * 80);
  } else {
    vlvShape = 10;
  }

  const chg24 = candidate.priceChange24hPct;
  let momentumBand = 40;
  if (chg24 >= 2 && chg24 <= 32) {
    momentumBand = 75 + ((chg24 - 2) / 30) * 25;
  } else if (chg24 > 32 && chg24 <= 75) {
    momentumBand = 70 - ((chg24 - 32) / 43) * 30;
  } else if (chg24 > -12 && chg24 < 2) {
    momentumBand = 55 + ((chg24 + 12) / 14) * 20;
  } else if (chg24 <= -12) {
    momentumBand = Math.max(10, 50 + chg24);
  } else {
    momentumBand = 25;
  }

  let buyTiltBonus = 0;
  if (
    typeof candidate.buys24h === 'number' &&
    typeof candidate.sells24h === 'number' &&
    candidate.buys24h + candidate.sells24h > 20
  ) {
    const buyShare = candidate.buys24h / (candidate.buys24h + candidate.sells24h);
    buyTiltBonus = clamp((buyShare - 0.5) * 40, -10, 12);
  }
  const rawAccumulation = clamp(0.6 * vlvShape + 0.4 * momentumBand + buyTiltBonus, 0, 100);

  // 3. Valuation Asymmetry: MCap/Liq depth + FDV/MCap dilution health
  const mcapToLiq = safeMcap / safeLiq;
  const fdvToMcap = safeFdv / safeMcap;
  const mcapLiqHealth = clamp(100 - Math.log2(Math.max(1, mcapToLiq / 4)) * 18, 10, 100);
  const fdvHealth = clamp(100 - Math.max(0, fdvToMcap - 1) * 22, 15, 100);
  const rawValuationAsymmetry = 0.55 * mcapLiqHealth + 0.45 * fdvHealth;

  // 4. Compression / Coiling Structure (reward tight OLS bullish coil, penalize exhaustion)
  const abs1h = Math.abs(candidate.priceChange1hPct);
  const abs24h = Math.abs(candidate.priceChange24hPct);
  const compressionBase =
    abs1h <= 7 ? 88 - abs1h * 2 : Math.max(20, 74 - (abs1h - 7) * 2.2);
  const driftBonus = abs24h >= 3 && abs24h <= 30 ? 8 : abs24h > 55 ? -15 : 0;
  const olsStructureBonus =
    regression.slopeDirection === 'BULLISH_COIL'
      ? 12
      : regression.slopeDirection === 'BULLISH_TREND'
        ? 6
        : regression.slopeDirection === 'DOWNTREND'
          ? -10
          : 0;
  const rawCompression = clamp(
    compressionBase + driftBonus + olsStructureBonus - overextensionPenalty,
    0,
    100
  );

  return {
    vlv: roundTo(vlv, 2),
    mcapToLiq: roundTo(mcapToLiq, 2),
    fdvToMcap: roundTo(fdvToMcap, 2),
    rawLiquidityDepth,
    rawAccumulation,
    rawValuationAsymmetry,
    rawCompression,
  };
}

/**
 * Runs deterministic Hard Gates + Log-Return Volatility + OLS Regression + Structural Trade Plan
 * + Universe-Relative Quantitative Scoring over all candidates in a scan run.
 */
export function evaluateAndScoreUniverse(
  candidates: RawTokenCandidate[],
  runId: string,
  config: ScanConfig = DEFAULT_SCAN_CONFIG,
  nowMs: number = Date.now()
): GermSnapshot[] {
  if (!candidates.length) return [];

  const evaluated = candidates.map((candidate) => {
    const gates = evaluateHardGates(candidate, config, nowMs);
    const volatility = computeLogReturnVolatility(candidate.candleCloses, {
      horizonHours: config.horizonHours,
      fatTailMultiplier: config.fatTailBuffer,
      candleSource: candidate.candleSource,
      fallback1hPct: candidate.priceChange1hPct,
      fallback24hPct: candidate.priceChange24hPct,
    });
    const regression = computeOlsLogRegression(candidate.candleCloses, candidate.priceUsd);
    const rawFactors = extractRawFactorMetrics(candidate, gates.overextensionPenalty, regression);
    return { candidate, gates, volatility, regression, rawFactors };
  });

  const normPool =
    evaluated.filter((e) => e.gates.status === 'QUALIFIED' || e.gates.status === 'WATCH')
      .length >= 2
      ? evaluated.filter((e) => e.gates.status === 'QUALIFIED' || e.gates.status === 'WATCH')
      : evaluated;

  const liqDist = normPool.map((e) => e.rawFactors.rawLiquidityDepth);
  const accDist = normPool.map((e) => e.rawFactors.rawAccumulation);
  const valDist = normPool.map((e) => e.rawFactors.rawValuationAsymmetry);
  const cmpDist = normPool.map((e) => e.rawFactors.rawCompression);

  const ttlMs = config.ttlMinutes * 60 * 1000;

  return evaluated.map(({ candidate, gates, volatility, regression, rawFactors }) => {
    const liqRel = normalizeInUniverse(rawFactors.rawLiquidityDepth, liqDist, 60);
    const liqAbs = clamp(((Math.log10(Math.max(1, candidate.liquidityUsd)) - 5) / 2.5) * 100, 0, 100);
    const liquidityDepthScore = roundTo(0.65 * liqRel + 0.35 * liqAbs, 1);

    const accRel = normalizeInUniverse(rawFactors.rawAccumulation, accDist, rawFactors.rawAccumulation);
    const accumulationMomentumScore = roundTo(0.6 * accRel + 0.4 * rawFactors.rawAccumulation, 1);

    const valRel = normalizeInUniverse(
      rawFactors.rawValuationAsymmetry,
      valDist,
      rawFactors.rawValuationAsymmetry
    );
    const valuationAsymmetryScore = roundTo(
      0.6 * valRel + 0.4 * rawFactors.rawValuationAsymmetry,
      1
    );

    const cmpRel = normalizeInUniverse(rawFactors.rawCompression, cmpDist, rawFactors.rawCompression);
    const compressionStructureScore = roundTo(
      clamp(0.55 * cmpRel + 0.45 * rawFactors.rawCompression - gates.overextensionPenalty * 0.5, 0, 100),
      1
    );

    const quantScore = Math.round(
      clamp(
        0.25 * liquidityDepthScore +
          0.3 * accumulationMomentumScore +
          0.2 * valuationAsymmetryScore +
          0.25 * compressionStructureScore,
        0,
        100
      )
    );

    const quantBreakdown: QuantBreakdown = {
      liquidityDepthScore,
      accumulationMomentumScore,
      valuationAsymmetryScore,
      compressionStructureScore,
      overextensionPenalty: gates.overextensionPenalty,
      volumeToLiquidityRatio: rawFactors.vlv,
      mcapToLiquidityRatio: rawFactors.mcapToLiq,
      fdvToMcapRatio: rawFactors.fdvToMcap,
      volume1hSurgeRatio: gates.volume1hSurgeRatio,
      volatility,
      regression,
    };

    const tradePlan = computeStructuralTradePlan(
      candidate.priceUsd,
      volatility,
      regression,
      candidate.candleLows,
      config
    );

    const fetchedMs = Date.parse(candidate.fetchedAt);
    const validFetchedMs = Number.isFinite(fetchedMs) ? fetchedMs : nowMs;
    const expiresAt = new Date(validFetchedMs + ttlMs).toISOString();

    const baseSnapshot: GermSnapshot = {
      id: `${runId}_${candidate.tokenId}`,
      runId,
      tokenId: candidate.tokenId,
      symbol: candidate.symbol.toUpperCase(),
      name: candidate.name,
      chain: candidate.chain,
      contractAddress: candidate.contractAddress,
      pairAddress: candidate.pairAddress,
      quoteSymbol: candidate.quoteSymbol || 'USDC',
      dexId: candidate.dexId || 'dex',
      pairUrl: candidate.pairUrl,
      discoveryOrigin: candidate.discoveryOrigin,
      fetchedAt: new Date(validFetchedMs).toISOString(),
      expiresAt,
      priceUsd: tradePlan.entryPrice,
      secondaryPriceUsd: candidate.secondaryPriceUsd ?? null,
      sourceDivergencePct: gates.sourceDivergencePct,
      priceChange1hPct: roundTo(candidate.priceChange1hPct, 2),
      priceChange24hPct: roundTo(candidate.priceChange24hPct, 2),
      priceChange7dPct:
        candidate.priceChange7dPct !== undefined && candidate.priceChange7dPct !== null
          ? roundTo(candidate.priceChange7dPct, 2)
          : null,
      volume24hUsd: Math.round(candidate.volume24hUsd),
      liquidityUsd: Math.round(candidate.liquidityUsd),
      marketCapUsd: Math.round(candidate.marketCapUsd),
      fdvUsd: Math.round(candidate.fdvUsd),
      holderConcentrationPct:
        candidate.holderConcentrationPct !== undefined && candidate.holderConcentrationPct !== null
          ? roundTo(candidate.holderConcentrationPct, 2)
          : null,
      unlockRiskScore:
        candidate.unlockRiskScore !== undefined && candidate.unlockRiskScore !== null
          ? Math.round(candidate.unlockRiskScore)
          : null,
      securityRiskScore: Math.round(clamp(candidate.securityRiskScore, 0, 100)),
      securityAuditStatus:
        candidate.securityAuditStatus ||
        (candidate.isHoneypot === false ? 'VERIFIED' : 'UNVERIFIED'),
      quantScore,
      quantBreakdown,
      qualScore: 50,
      compositeScore: Math.round(config.quantWeight * quantScore + config.qualWeight * 50),
      rank: null,
      status: gates.status,
      disqualificationReasons: gates.disqualificationReasons,
      antiFloodFlags: gates.antiFloodFlags,
      tradePlan,
      groundedNarrative: {
        narrativeThesis: '',
        verifiedCatalysts: candidate.verifiedCatalystNotes || [],
        riskFactors: [],
        qualScore: 50,
        telegramSummary: '',
        modelUsed: 'deterministic-baseline',
        generatedAt: new Date(nowMs).toISOString(),
        validationPassed: true,
        strippedClaims: [],
      },
      provenance: candidate.provenance,
      verifiedExchangeListings: candidate.verifiedExchangeListings || [],
    };

    const deterministicNarrative = buildDeterministicNarrative(
      baseSnapshot,
      candidate.verifiedCatalystNotes || [],
      config
    );
    baseSnapshot.groundedNarrative = deterministicNarrative;
    baseSnapshot.qualScore = deterministicNarrative.qualScore;
    // P0 (audit): disqualified tokens and tokens with unverified critical inputs must not
    // carry a composite score that looks like a ranking.
    baseSnapshot.compositeScore = applyCompositeCompletenessCap({
      status: baseSnapshot.status,
      compositeScore:
        config.quantWeight * baseSnapshot.quantScore + config.qualWeight * baseSnapshot.qualScore,
      volatilityVerified: volatility.verified,
      regressionVerified: regression.verified,
      goPlusVerified: candidate.securityAuditStatus === 'VERIFIED',
    }).compositeScore;

    return baseSnapshot;
  });
}

export interface VerifiedCexMapping {
  chainId: string;
  contractAddress: string;
  decimals: number;
  cexBase: string;
}

/**
 * Bitget listing resolution (audit P0). A CEX ticker is never matched to a DEX token by symbol alone:
 * a match requires a verified mapping whose (chainId, contractAddress, decimals) all equal the DEX
 * token's, and whose cexBase has a live Bitget price. Missing decimals never match.
 */
export function resolveBitgetListing(input: {
  chainId: string;
  contractAddress: string;
  decimals: number | null;
  cexPriceBySymbol: Map<string, number>;
  verifiedMappings?: VerifiedCexMapping[];
}): { listed: boolean; secondaryPriceUsd: number | null } {
  if (input.decimals === null || !Number.isInteger(input.decimals)) {
    return { listed: false, secondaryPriceUsd: null };
  }
  const chain = input.chainId.toLowerCase();
  const address = input.contractAddress.toLowerCase();
  const mapping = (input.verifiedMappings || []).find(
    (m) =>
      m.chainId.toLowerCase() === chain &&
      m.contractAddress.toLowerCase() === address &&
      m.decimals === input.decimals
  );
  if (!mapping) return { listed: false, secondaryPriceUsd: null };
  const price = input.cexPriceBySymbol.get(mapping.cexBase.toUpperCase());
  if (price === undefined || !Number.isFinite(price) || price <= 0) {
    return { listed: false, secondaryPriceUsd: null };
  }
  return { listed: true, secondaryPriceUsd: price };
}

export function isSnapshotStale(snapshot: Pick<GermSnapshot, 'expiresAt'>, nowMs = Date.now()): boolean {
  const exp = Date.parse(snapshot.expiresAt);
  if (!Number.isFinite(exp)) return true;
  return nowMs > exp;
}

export function isRunStale(run: Pick<ScanRun, 'expiresAt'> | null | undefined, nowMs = Date.now()): boolean {
  if (!run) return true;
  const exp = Date.parse(run.expiresAt);
  if (!Number.isFinite(exp)) return true;
  return nowMs > exp;
}
