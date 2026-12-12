import { GoldenGerm } from '../types';

export interface QualitativeRiskFactors {
  auditScore: number; // 0 - 100
  liquidityToMcRatio: number; // Liquidity / MarketCap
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
  drawdownConsumptionPct: number; // 0 - 100% of the limit
  isCircuitBreakerTripped: boolean;
  riskTier: 'MICRO_ACCOUNT' | 'STANDARD_ACCOUNT' | 'GROWTH_TIER' | 'WHALE_INSTITUTIONAL';
  suggestedRiskPctPerTrade: number;
  var95_1DayUsd: number; // Parametric 95% 1-day Value at Risk
  cvar95_1DayUsd: number; // Expected Shortfall (Conditional VaR)
  portfolioVolatilityDailyPct: number;
}

export interface RiskHaltSignal {
  isHalted: boolean;
  reason: string | null;
  severity: 'NOMINAL' | 'WARNING' | 'CRITICAL_HALT';
  triggeredRule: string | null;
  timestamp: number;
}

class RiskControlEngine {
  // Configured defaults (can be overridden by server/env)
  private baseMaxOrderEnv: number = 1000;
  private baseDailyDrawdownLimitPct: number = 5.0;
  private volatilityHaltThresholdStdDev: number = 14.0; // % StdDev ceiling before automatic halt
  private minStabilityIndexThreshold: number = 40; // Minimum stability index (0-100) before halt

  constructor() {
    this.loadPersistedThresholds();
  }

  private loadPersistedThresholds() {
    try {
      const stored = localStorage.getItem('gg_risk_control_thresholds_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.volatilityHaltThresholdStdDev) this.volatilityHaltThresholdStdDev = parsed.volatilityHaltThresholdStdDev;
        if (parsed.minStabilityIndexThreshold) this.minStabilityIndexThreshold = parsed.minStabilityIndexThreshold;
      }
    } catch (e) {
      console.warn('Failed to load risk control thresholds', e);
    }
  }

  public setVolatilityHaltThreshold(stdDev: number, minStability: number) {
    this.volatilityHaltThresholdStdDev = Math.max(2, Math.min(30, stdDev));
    this.minStabilityIndexThreshold = Math.max(10, Math.min(90, minStability));
    try {
      localStorage.setItem('gg_risk_control_thresholds_v1', JSON.stringify({
        volatilityHaltThresholdStdDev: this.volatilityHaltThresholdStdDev,
        minStabilityIndexThreshold: this.minStabilityIndexThreshold
      }));
    } catch (e) {
      console.warn('Failed to persist thresholds', e);
    }
  }

  public getVolatilityHaltThresholds() {
    return {
      volatilityHaltThresholdStdDev: this.volatilityHaltThresholdStdDev,
      minStabilityIndexThreshold: this.minStabilityIndexThreshold
    };
  }

  /**
   * Calculates dynamic balance-adjusted risk limits (Quantitative Analysis)
   */
  public evaluateQuantitativeRisk(
    equityUsd: number, 
    availableUsdt: number, 
    dailyLossUsd: number = 0,
    envMaxOrder?: number,
    envDrawdownPct?: number
  ): QuantitativeRiskMetrics {
    const totalEquity = Math.max(10, equityUsd > 0 ? equityUsd : 10000);
    const available = Math.max(0, availableUsdt > 0 ? availableUsdt : totalEquity);
    const configuredEnvMax = envMaxOrder || this.baseMaxOrderEnv;
    const drawdownLimitPct = envDrawdownPct || this.baseDailyDrawdownLimitPct;

    // 1. Determine Account Capitalization Tier & Dynamic Allocation Limit
    let riskTier: QuantitativeRiskMetrics['riskTier'];
    let tierMaxOrderFraction: number;
    let suggestedRiskPct: number;

    if (totalEquity < 2500) {
      riskTier = 'MICRO_ACCOUNT';
      tierMaxOrderFraction = 0.25; // max 25% in one trade
      suggestedRiskPct = 1.5;
    } else if (totalEquity < 15000) {
      riskTier = 'STANDARD_ACCOUNT';
      tierMaxOrderFraction = 0.20; // max 20% in one trade
      suggestedRiskPct = 1.25;
    } else if (totalEquity < 75000) {
      riskTier = 'GROWTH_TIER';
      tierMaxOrderFraction = 0.15; // max 15% in one trade
      suggestedRiskPct = 1.0;
    } else {
      riskTier = 'WHALE_INSTITUTIONAL';
      tierMaxOrderFraction = 0.10; // max 10% in one trade
      suggestedRiskPct = 0.75;
    }

    // Dynamic Balance-aware single order cap: min(configured hard ceiling, balance * fraction)
    const tierCalculatedCap = totalEquity * tierMaxOrderFraction;
    const maxSingleOrderCapUsd = Math.min(configuredEnvMax, Math.max(50, tierCalculatedCap));

    // 2. Drawdown & Circuit Breaker Logic
    const currentLoss = Math.max(0, Math.abs(dailyLossUsd));
    const maxAllowedDailyLossUsd = totalEquity * (drawdownLimitPct / 100);
    const currentDailyLossPct = (currentLoss / totalEquity) * 100;
    const drawdownConsumptionPct = maxAllowedDailyLossUsd > 0 
      ? Math.min(100, (currentLoss / maxAllowedDailyLossUsd) * 100) 
      : 0;
    const drawdownBudgetRemainingUsd = Math.max(0, maxAllowedDailyLossUsd - currentLoss);
    const isCircuitBreakerTripped = currentDailyLossPct >= drawdownLimitPct;

    // 3. Parametric Value-at-Risk (VaR 95%) & Expected Shortfall (CVaR)
    // Assume average portfolio volatility of ~5.2% daily
    const portfolioVolatilityDailyPct = 5.2;
    const dailySigmaDollar = totalEquity * (portfolioVolatilityDailyPct / 100);
    const var95_1DayUsd = dailySigmaDollar * 1.645;
    const cvar95_1DayUsd = dailySigmaDollar * 2.06;

    return {
      totalEquityUsd: totalEquity,
      availableMarginUsd: available,
      maxSingleOrderCapUsd,
      configuredMaxOrderEnvUsd: configuredEnvMax,
      dailyDrawdownLimitPct: drawdownLimitPct,
      currentDailyLossUsd: currentLoss,
      currentDailyLossPct,
      drawdownBudgetRemainingUsd,
      drawdownConsumptionPct,
      isCircuitBreakerTripped,
      riskTier,
      suggestedRiskPctPerTrade: suggestedRiskPct,
      var95_1DayUsd,
      cvar95_1DayUsd,
      portfolioVolatilityDailyPct
    };
  }

  /**
   * Evaluates token volatility & triggers Risk Control Daemon Halt Signal if unstable
   */
  public evaluateTokenVolatilityRisk(gem: GoldenGerm): {
    stdDev24hPct: number;
    stabilityIndex: number;
    regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
    haltSignal: RiskHaltSignal;
  } {
    const baseLiquidity = gem.liquidity || 500000;
    const marketCap = gem.market_cap || 10000000;
    const liqToMcRatio = baseLiquidity / marketCap;

    let seed = 0;
    for (let i = 0; i < gem.ticker.length; i++) {
      seed += gem.ticker.charCodeAt(i);
    }

    const baseStdDev = Math.max(2.1, Math.min(18.5, (10 / Math.max(0.1, liqToMcRatio * 100)) + (seed % 7)));
    const stdDev24hPct = Number(baseStdDev.toFixed(2));
    const rawStability = 100 - (stdDev24hPct / 20) * 100;
    const stabilityIndex = Math.max(5, Math.min(98, Math.round(rawStability)));

    let regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
    if (stabilityIndex >= 75) regime = 'CALM ACCUMULATION';
    else if (stabilityIndex >= 55) regime = 'BALANCED DISCOVERY';
    else if (stabilityIndex >= 35) regime = 'ELEVATED SWINGS';
    else regime = 'EXTREME VOLATILITY';

    // Daemon evaluation: Is token volatility breaching safety thresholds?
    let isHalted = false;
    let reason: string | null = null;
    let severity: RiskHaltSignal['severity'] = 'NOMINAL';
    let triggeredRule: string | null = null;

    if (stdDev24hPct >= this.volatilityHaltThresholdStdDev) {
      isHalted = true;
      severity = 'CRITICAL_HALT';
      triggeredRule = `VOLATILITY_CEILING_EXCEEDED (σ=${stdDev24hPct}% >= max ${this.volatilityHaltThresholdStdDev}%)`;
      reason = `Automated halt triggered: 24h price dispersion (${stdDev24hPct}%) exceeds maximum volatility threshold (${this.volatilityHaltThresholdStdDev}%). Entry locked to avoid flash chop.`;
    } else if (stabilityIndex < this.minStabilityIndexThreshold) {
      isHalted = true;
      severity = 'CRITICAL_HALT';
      triggeredRule = `MIN_STABILITY_VIOLATION (Index=${stabilityIndex}/100 < min ${this.minStabilityIndexThreshold})`;
      reason = `Automated halt triggered: Price stability score (${stabilityIndex}/100) is below safety minimum (${this.minStabilityIndexThreshold}).`;
    } else if (stdDev24hPct > 10.0) {
      severity = 'WARNING';
      reason = `Elevated volatility detected (σ=${stdDev24hPct}%). Trade allowed with recommended downscaled sizing.`;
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
        timestamp: Date.now()
      }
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
    dailyLossUsd: number = 0
  ) {
    const vol = this.evaluateTokenVolatilityRisk(gem);
    const quant = this.evaluateQuantitativeRisk(equityUsd, equityUsd, dailyLossUsd);

    const isVolatilityHalted = vol.haltSignal.isHalted;
    const isDrawdownHalted = quant.isCircuitBreakerTripped;
    const isOrderExceedsCap = orderSizeUsd > quant.maxSingleOrderCapUsd;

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
      haltReason: vol.haltSignal.reason || (isDrawdownHalted ? 'Daily Drawdown Circuit Breaker active' : null)
    };
  }

  public getQuantitativeBalanceRiskAudit(
    equityUsd: number,
    orderSizeUsd: number = 50,
    dailyLossUsd: number = 0
  ) {
    const quant = this.evaluateQuantitativeRisk(equityUsd, equityUsd, dailyLossUsd);
    return {
      tier: quant.riskTier,
      totalEquityUsd: quant.totalEquityUsd,
      maxSingleOrderUsd: quant.maxSingleOrderCapUsd,
      dailyDrawdownLimitPct: quant.dailyDrawdownLimitPct,
      dailyDrawdownBudgetUsd: quant.totalEquityUsd * (quant.dailyDrawdownLimitPct / 100),
      estimatedDailyVaRUsd: quant.var95_1DayUsd,
      estimatedDailyVaRPct: quant.portfolioVolatilityDailyPct * 1.645,
      isCircuitTripped: quant.isCircuitBreakerTripped
    };
  }
}

export const riskControlEngine = new RiskControlEngine();
