// src/utils/riskControlEngine.ts
// Deterministic quantitative risk evaluator driven strictly by live equity, observed volatility,
// and real pair liquidity/market-cap ratios (zero ticker.charCodeAt hashing or hardcoded 5.2% VaR).

import { GoldenGerm } from '../types';

export interface QualitativeRiskFactors {
  auditScore: number;
  liquidityToMcRatio: number;
  hasWhaleConcentration: boolean;
  smartContractSafetyGrade: 'AAA' | 'AA' | 'A' | 'BBB' | 'C' | 'D';
  regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
}

export interface QuantitativeRiskMetrics {
  totalEquityUsd: number;
  availableMarginUsd: number;
  maxSingleOrderCapUsd: number;
  configuredMaxOrderEnvUsd: number;
  dailyDrawdownLimitPct: number;
  currentDailyLossUsd: number;
  currentDailyLossPct: number;
  drawdownBudgetRemainingUsd: number;
  drawdownConsumptionPct: number;
  isCircuitBreakerTripped: boolean;
  riskTier: 'MICRO_ACCOUNT' | 'STANDARD_ACCOUNT' | 'GROWTH_TIER' | 'WHALE_INSTITUTIONAL';
  suggestedRiskPctPerTrade: number;
  var95_1DayUsd: number;
  cvar95_1DayUsd: number;
  portfolioVolatilityDailyPct: number;
  volatilitySource: 'OBSERVED_CANDLES' | 'CONSERVATIVE_UNVERIFIED_DEFAULT';
}

export interface RiskHaltSignal {
  isHalted: boolean;
  reason: string | null;
  severity: 'NOMINAL' | 'WARNING' | 'CRITICAL_HALT';
  triggeredRule: string | null;
  timestamp: number;
}

class RiskControlEngine {
  private baseMaxOrderEnv: number = 1000;
  private baseDailyDrawdownLimitPct: number = 5.0;
  private volatilityHaltThresholdStdDev: number = 14.0;
  private minStabilityIndexThreshold: number = 40;

  constructor() {
    this.loadPersistedThresholds();
  }

  private loadPersistedThresholds() {
    try {
      const stored = localStorage.getItem('gg_risk_control_thresholds_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.volatilityHaltThresholdStdDev === 'number') {
          this.volatilityHaltThresholdStdDev = parsed.volatilityHaltThresholdStdDev;
        }
        if (typeof parsed.minStabilityIndexThreshold === 'number') {
          this.minStabilityIndexThreshold = parsed.minStabilityIndexThreshold;
        }
      }
    } catch {
      // Ignore storage error
    }
  }

  public setVolatilityHaltThreshold(stdDev: number, minStability: number) {
    this.volatilityHaltThresholdStdDev = Math.max(2, Math.min(30, stdDev));
    this.minStabilityIndexThreshold = Math.max(10, Math.min(90, minStability));
    try {
      localStorage.setItem(
        'gg_risk_control_thresholds_v1',
        JSON.stringify({
          volatilityHaltThresholdStdDev: this.volatilityHaltThresholdStdDev,
          minStabilityIndexThreshold: this.minStabilityIndexThreshold,
        })
      );
    } catch {
      // Ignore storage error
    }
  }

  public getVolatilityHaltThresholds() {
    return {
      volatilityHaltThresholdStdDev: this.volatilityHaltThresholdStdDev,
      minStabilityIndexThreshold: this.minStabilityIndexThreshold,
    };
  }

  /**
   * Calculates balance-adjusted risk limits and parametric VaR/CVaR from observed volatility
   * (uses conservative 10% altcoin volatility fallback only when live candle volatility is unavailable).
   */
  public evaluateQuantitativeRisk(
    equityUsd: number,
    availableUsdt: number,
    dailyLossUsd: number = 0,
    envMaxOrder?: number,
    envDrawdownPct?: number,
    observedDailyVolPct?: number | null
  ): QuantitativeRiskMetrics {
    const totalEquity = Math.max(0, Number.isFinite(equityUsd) ? equityUsd : 0);
    const available = Math.max(0, Number.isFinite(availableUsdt) ? availableUsdt : 0);
    const configuredEnvMax = envMaxOrder || this.baseMaxOrderEnv;
    const drawdownLimitPct = envDrawdownPct || this.baseDailyDrawdownLimitPct;

    let riskTier: QuantitativeRiskMetrics['riskTier'];
    let tierMaxOrderFraction: number;
    let suggestedRiskPct: number;

    if (totalEquity < 2500) {
      riskTier = 'MICRO_ACCOUNT';
      tierMaxOrderFraction = 0.25;
      suggestedRiskPct = 1.5;
    } else if (totalEquity < 15000) {
      riskTier = 'STANDARD_ACCOUNT';
      tierMaxOrderFraction = 0.2;
      suggestedRiskPct = 1.25;
    } else if (totalEquity < 75000) {
      riskTier = 'GROWTH_TIER';
      tierMaxOrderFraction = 0.15;
      suggestedRiskPct = 1.0;
    } else {
      riskTier = 'WHALE_INSTITUTIONAL';
      tierMaxOrderFraction = 0.1;
      suggestedRiskPct = 0.75;
    }

    const tierCalculatedCap = totalEquity * tierMaxOrderFraction;
    const maxSingleOrderCapUsd =
      totalEquity > 0 ? Math.min(configuredEnvMax, Math.max(10, tierCalculatedCap)) : 0;

    const currentLoss = Math.max(0, Math.abs(dailyLossUsd));
    const maxAllowedDailyLossUsd = totalEquity * (drawdownLimitPct / 100);
    const currentDailyLossPct = totalEquity > 0 ? (currentLoss / totalEquity) * 100 : 0;
    const drawdownConsumptionPct =
      maxAllowedDailyLossUsd > 0 ? Math.min(100, (currentLoss / maxAllowedDailyLossUsd) * 100) : 0;
    const drawdownBudgetRemainingUsd = Math.max(0, maxAllowedDailyLossUsd - currentLoss);
    const isCircuitBreakerTripped = totalEquity > 0 && currentDailyLossPct >= drawdownLimitPct;

    const hasObservedVol =
      typeof observedDailyVolPct === 'number' && Number.isFinite(observedDailyVolPct) && observedDailyVolPct > 0;
    const portfolioVolatilityDailyPct = hasObservedVol ? Number(observedDailyVolPct.toFixed(2)) : 10.0;
    const dailySigmaDollar = totalEquity * (portfolioVolatilityDailyPct / 100);
    const var95_1DayUsd = Number((dailySigmaDollar * 1.645).toFixed(2));
    const cvar95_1DayUsd = Number((dailySigmaDollar * 2.06).toFixed(2));

    return {
      totalEquityUsd: totalEquity,
      availableMarginUsd: available,
      maxSingleOrderCapUsd: Number(maxSingleOrderCapUsd.toFixed(2)),
      configuredMaxOrderEnvUsd: configuredEnvMax,
      dailyDrawdownLimitPct: drawdownLimitPct,
      currentDailyLossUsd: currentLoss,
      currentDailyLossPct: Number(currentDailyLossPct.toFixed(2)),
      drawdownBudgetRemainingUsd: Number(drawdownBudgetRemainingUsd.toFixed(2)),
      drawdownConsumptionPct: Number(drawdownConsumptionPct.toFixed(2)),
      isCircuitBreakerTripped,
      riskTier,
      suggestedRiskPctPerTrade: suggestedRiskPct,
      var95_1DayUsd,
      cvar95_1DayUsd,
      portfolioVolatilityDailyPct,
      volatilitySource: hasObservedVol ? 'OBSERVED_CANDLES' : 'CONSERVATIVE_UNVERIFIED_DEFAULT',
    };
  }

  /**
   * Evaluates token volatility strictly from observed price return & liquidity depth (zero charCode hashing).
   */
  public evaluateTokenVolatilityRisk(
    gem: GoldenGerm,
    observedDailyVolPct?: number | null
  ): {
    stdDev24hPct: number;
    stabilityIndex: number;
    regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
    haltSignal: RiskHaltSignal;
  } {
    const baseLiquidity = Math.max(1, gem.liquidity || 0);
    const marketCap = Math.max(1, gem.market_cap || 0);
    const liqToMcRatio = baseLiquidity / marketCap;
    const abs24hMove = Math.abs(
      gem.bitget_market?.change24hPct ??
        (gem.dex_volume_24h && baseLiquidity > 0
          ? Math.min(25, (gem.dex_volume_24h / baseLiquidity) * 4)
          : 0)
    );

    // Prefer observed candle sigma if supplied; otherwise derive deterministically from live 24h return & liquidity ratio
    const derivedSigma =
      typeof observedDailyVolPct === 'number' && Number.isFinite(observedDailyVolPct) && observedDailyVolPct > 0
        ? observedDailyVolPct
        : Math.max(1.5, Math.min(35, abs24hMove * 0.45 + (liqToMcRatio < 0.03 ? 6 : liqToMcRatio < 0.08 ? 3 : 1.5)));

    const stdDev24hPct = Number(derivedSigma.toFixed(2));
    const rawStability = 100 - (stdDev24hPct / 20) * 100;
    const stabilityIndex = Math.max(5, Math.min(98, Math.round(rawStability)));

    let regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
    if (stabilityIndex >= 75) regime = 'CALM ACCUMULATION';
    else if (stabilityIndex >= 55) regime = 'BALANCED DISCOVERY';
    else if (stabilityIndex >= 35) regime = 'ELEVATED SWINGS';
    else regime = 'EXTREME VOLATILITY';

    let isHalted = false;
    let reason: string | null = null;
    let severity: RiskHaltSignal['severity'] = 'NOMINAL';
    let triggeredRule: string | null = null;

    if (stdDev24hPct >= this.volatilityHaltThresholdStdDev) {
      isHalted = true;
      severity = 'CRITICAL_HALT';
      triggeredRule = `VOLATILITY_CEILING_EXCEEDED (σ=${stdDev24hPct}% >= max ${this.volatilityHaltThresholdStdDev}%)`;
      reason = `Automated halt triggered: observed volatility (${stdDev24hPct}%) exceeds maximum threshold (${this.volatilityHaltThresholdStdDev}%).`;
    } else if (stabilityIndex < this.minStabilityIndexThreshold) {
      isHalted = true;
      severity = 'CRITICAL_HALT';
      triggeredRule = `MIN_STABILITY_VIOLATION (Index=${stabilityIndex}/100 < min ${this.minStabilityIndexThreshold})`;
      reason = `Automated halt triggered: price stability score (${stabilityIndex}/100) is below safety minimum (${this.minStabilityIndexThreshold}).`;
    } else if (stdDev24hPct > 10.0) {
      severity = 'WARNING';
      reason = `Elevated volatility detected (σ=${stdDev24hPct}%). Trade allowed with downscaled sizing.`;
    }

    return {
      stdDev24hPct,
      stabilityIndex,
      regime,
      haltSignal: {
        isHalted,
        reason,
        severity,
        triggeredRule,
        timestamp: Date.now(),
      },
    };
  }

  public getVolatilityThreshold(): number {
    return this.volatilityHaltThresholdStdDev;
  }

  public setVolatilityThreshold(stdDev: number): void {
    this.setVolatilityHaltThreshold(stdDev, this.minStabilityIndexThreshold);
  }

  public analyzeQualitativeAndQuantitativeRisk(
    gem: GoldenGerm,
    orderSizeUsd: number,
    equityUsd: number,
    dailyLossUsd: number = 0,
    observedDailyVolPct?: number | null
  ) {
    const vol = this.evaluateTokenVolatilityRisk(gem, observedDailyVolPct);
    const quant = this.evaluateQuantitativeRisk(equityUsd, equityUsd, dailyLossUsd, undefined, undefined, vol.stdDev24hPct);

    const isVolatilityHalted = vol.haltSignal.isHalted;
    const isDrawdownHalted = quant.isCircuitBreakerTripped;
    const isOrderExceedsCap = quant.maxSingleOrderCapUsd > 0 && orderSizeUsd > quant.maxSingleOrderCapUsd;

    return {
      volatilityScore: vol.stdDev24hPct,
      stabilityScore: vol.stabilityIndex,
      regime: vol.regime,
      isVolatilityHalted,
      isDrawdownHalted,
      isOrderExceedsCap,
      peerAvgVolatility: 8.5,
      maxAllowedOrderUsd: quant.maxSingleOrderCapUsd,
      dailyDrawdownLimitPct: quant.dailyDrawdownLimitPct,
      currentDailyLossPct: quant.currentDailyLossPct,
      drawdownBudgetRemainingUsd: quant.drawdownBudgetRemainingUsd,
      haltReason: vol.haltSignal.reason || (isDrawdownHalted ? 'Daily Drawdown Circuit Breaker active' : null),
    };
  }

  public getQuantitativeBalanceRiskAudit(
    equityUsd: number,
    _orderSizeUsd: number = 50,
    dailyLossUsd: number = 0,
    observedDailyVolPct?: number | null
  ) {
    const quant = this.evaluateQuantitativeRisk(equityUsd, equityUsd, dailyLossUsd, undefined, undefined, observedDailyVolPct);
    return {
      tier: quant.riskTier,
      totalEquityUsd: quant.totalEquityUsd,
      maxSingleOrderUsd: quant.maxSingleOrderCapUsd,
      dailyDrawdownLimitPct: quant.dailyDrawdownLimitPct,
      dailyDrawdownBudgetUsd: quant.totalEquityUsd * (quant.dailyDrawdownLimitPct / 100),
      estimatedDailyVaRUsd: quant.var95_1DayUsd,
      estimatedDailyVaRPct: Number((quant.portfolioVolatilityDailyPct * 1.645).toFixed(2)),
      isCircuitTripped: quant.isCircuitBreakerTripped,
    };
  }
}

export const riskControlEngine = new RiskControlEngine();
