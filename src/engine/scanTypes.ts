// src/engine/scanTypes.ts
// Canonical schemas for ScanRun, GermSnapshot, AlertDelivery, Finnhub Macro Regime,
// deterministic Log-Return Volatility, OLS Linear Regression, and Fractional Kelly Risk Sizing.

export type ScanRunStatus = 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
export type SnapshotStatus = 'QUALIFIED' | 'WATCH' | 'DISQUALIFIED' | 'CONFLICTED';
export type SecurityAuditStatus = 'VERIFIED' | 'UNVERIFIED' | 'FAILED';
export type AlertChannel = 'TELEGRAM' | 'WEB' | 'PUSH';
export type AlertTier = 'RANK_1' | 'TOP_3' | 'WATCHLIST_TRIGGER';
export type AlertDeliveryStatus = 'SENT' | 'SKIPPED_DUPLICATE' | 'FAILED' | 'DRY_RUN';
export type MacroRegimeLabel = 'RISK_ON' | 'NEUTRAL' | 'RISK_OFF';
export type SlopeDirection =
  | 'BULLISH_COIL'
  | 'BULLISH_TREND'
  | 'FLAT_CONSOLIDATION'
  | 'DOWNTREND'
  | 'UNVERIFIED';

export interface SourceHealthEntry {
  provider: string;
  status: 'OK' | 'DEGRADED' | 'FAILED';
  latencyMs: number;
  checkedAt: string; // UTC ISO timestamp
  httpStatus?: number | null;
  errorCount: number;
  message?: string;
}

export interface MacroHeadline {
  headline: string;
  source: string;
  datetimeUtc: string;
  url: string;
}

export interface MacroRegimeSnapshot {
  regime: MacroRegimeLabel;
  finnhubConfigured: boolean;
  btcPriceUsd: number | null;
  btcChange24hPct: number | null;
  ethPriceUsd: number | null;
  ethChange24hPct: number | null;
  spyChangePct: number | null;
  qqqChangePct: number | null;
  headlines: MacroHeadline[];
  source: string;
  fetchedAt: string;
}

export interface ScanConfig {
  ttlMinutes: number;
  maxPriceUsd: number; // Legacy unit-price ceiling. Only applied when enforceUnitPriceCeiling is true.
  enforceUnitPriceCeiling: boolean; // Default false: unit price is not a selection criterion (audit C-1).
  minLiquidityUsd: number; // Default $250,000
  minMarketCapUsd: number; // Default $2,000,000
  maxMarketCapUsd: number; // Default $150,000,000
  minVlvRatio: number; // Reject illiquid / dead pools (vol24h / liq)
  maxVlvBlowoffRatio: number; // Reject extreme churn / blow-off pools
  maxFdvToMcapRatio: number; // Penalize/block heavy FDV overhang
  maxTaxPct: number; // Strict buy/sell tax ceiling (<= 5%)
  maxSourceDivergencePct: number; // Strict CEX/DEX divergence ceiling (<= 5% for Bitget pairs)
  max1hSpikePct: number;
  max24hSpikePct: number;
  max1hVolumeSurgeRatio: number; // 1h vol vs avg hourly vol (vol24h / 24)
  maxTop10HolderPct: number;
  maxUnlockRiskScore: number;
  maxSecurityRiskScore: number;
  requireGoPlusVerified?: boolean; // Strict fail-closed GoPlus audit gate (default true)
  stopLossPct: number; // Hard max stop-loss cap, e.g. 0.15 for -15%
  stopSigmaMultiplier: number; // Volatility multiplier k_sl for structural stop
  horizonHours: number; // Volatility scaling horizon in hours (default 24h)
  fatTailBuffer: number; // Fat-tail multiplier (default 1.25)
  targetMultipliers: number[]; // Fallback / reference multipliers [2, 5, 10]
  quantWeight: number; // default 0.75
  qualWeight: number; // default 0.25
}

export const DEFAULT_SCAN_CONFIG: ScanConfig = {
  ttlMinutes: 15,
  maxPriceUsd: 1.0,
  enforceUnitPriceCeiling: false,
  minLiquidityUsd: 250_000,
  minMarketCapUsd: 2_000_000,
  maxMarketCapUsd: 150_000_000,
  minVlvRatio: 0.12,
  maxVlvBlowoffRatio: 10.0,
  maxFdvToMcapRatio: 4.5,
  maxTaxPct: 5.0,
  maxSourceDivergencePct: 5.0,
  max1hSpikePct: 28,
  max24hSpikePct: 95,
  max1hVolumeSurgeRatio: 6.5,
  maxTop10HolderPct: 45,
  maxUnlockRiskScore: 70,
  maxSecurityRiskScore: 60,
  requireGoPlusVerified: true,
  stopLossPct: 0.15,
  stopSigmaMultiplier: 1.65,
  horizonHours: 24,
  fatTailBuffer: 1.25,
  targetMultipliers: [2, 5, 10],
  quantWeight: 0.75,
  qualWeight: 0.25,
};

export interface FieldProvenance {
  source: string;
  fetchedAt: string; // UTC ISO string
  httpStatus: number;
  verified: boolean;
  note?: string;
}

export interface VolatilityTelemetry {
  sampleCount: number;
  barLogStdDev: number; // Sample std dev s of hourly log returns
  horizonHours: number;
  fatTailMultiplier: number;
  scaledVolatilityPct: number; // Horizon-scaled sigma (%) with fat-tail buffer
  candleSource: string;
  verified: boolean;
}

export interface OlsRegressionTelemetry {
  sampleCount: number;
  interceptAlpha: number;
  slopeBeta: number; // OLS slope per bar on ln(P_t)
  slopePctPerBar: number; // Approx % drift per bar
  residualStdError: number; // sigma_e
  rSquared: number;
  slopeDirection: SlopeDirection;
  lowerBandPrice: number | null;
  upperBandPrice: number | null;
  verified: boolean;
}

export interface TargetPriceLevel {
  label?: string; // e.g., 'TP1', 'TP2', 'TP3'
  multiplier: number;
  priceUsd: number;
  rationale?: string;
}

export interface TradePlan {
  entryPrice: number;
  stopLossPct: number;
  stopLossPrice: number;
  stopLossMethod?: 'VOLATILITY_REGRESSION' | 'MAX_STOP_CAP';
  targetMultipliers: number[];
  targetPrices: TargetPriceLevel[];
}

export interface QuantBreakdown {
  liquidityDepthScore: number; // 0-100 (weight 25%)
  accumulationMomentumScore: number; // 0-100 (weight 30%)
  valuationAsymmetryScore: number; // 0-100 (weight 20%)
  compressionStructureScore: number; // 0-100 (weight 25%)
  overextensionPenalty: number; // 0-45 deducted inside compressionStructureScore
  volumeToLiquidityRatio: number;
  mcapToLiquidityRatio: number;
  fdvToMcapRatio: number;
  volume1hSurgeRatio?: number | null;
  volatility?: VolatilityTelemetry;
  regression?: OlsRegressionTelemetry;
}

export interface RiskSizingInput {
  equityUsd: number;
  availableUsdtUsd: number;
  maxRiskPct: number; // e.g., 1.5 (%)
  entryPrice: number;
  stopLossPrice: number;
  takeProfit1Price?: number;
  winProbability: number; // p in (0, 1), e.g., 0.48
  payoffRatio?: number; // b = AvgWin / AvgLoss; derived from TP/SL if omitted
  kellyFractionMultiplier: number; // kappa, e.g., 0.25 (quarter-Kelly)
  useKellyCap: boolean;
  maxPositionUsd: number;
  maxConcurrentExposureUsd: number;
  currentOpenExposureUsd: number;
  dailyRealizedPnlUsd: number;
  dailyUnrealizedPnlUsd: number;
  maxDailyDrawdownPct: number; // Circuit breaker ceiling, e.g., 5.0%
  feeAndSlippagePct?: number; // Optional round-trip fee + slippage % (e.g., 0.35)
}

export interface RiskSizingOutput {
  riskUsd: number;
  stopDistanceFrac: number;
  payoffRatioB: number;
  riskBoundedPositionUsd: number;
  kellyFullFraction: number;
  kellySafeFraction: number;
  kellyCappedPositionUsd: number;
  remainingExposureHeadroomUsd: number;
  finalPositionUsd: number;
  recommendedQty: number;
  dailyNetPnlUsd: number;
  dailyDrawdownPct: number;
  circuitBreakerTripped: boolean;
  cappedBy:
    | 'RISK_BUDGET'
    | 'FRACTIONAL_KELLY'
    | 'MAX_POSITION_USD'
    | 'CONCURRENT_EXPOSURE'
    | 'AVAILABLE_USDT'
    | 'DAILY_DRAWDOWN_BREAKER'
    | 'INVALID_INPUTS';
}

export interface VerifiedCatalyst {
  claim: string;
  source: string;
  timeframe: string;
}

export interface RiskFactor {
  risk: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface GroundedNarrative {
  narrativeThesis: string;
  verifiedCatalysts: VerifiedCatalyst[];
  riskFactors: RiskFactor[];
  qualScore: number; // 0-100
  telegramSummary: string;
  bitgetExecutionUrl?: string;
  clientOid?: string;
  modelUsed: string;
  generatedAt: string;
  validationPassed: boolean;
  strippedClaims: string[];
}

export interface RawTokenCandidate {
  tokenId: string; // `${chain.toLowerCase()}_${contractAddress.toLowerCase()}`
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string;
  pairAddress: string;
  quoteSymbol: string;
  dexId: string;
  pairUrl?: string;
  fetchedAt: string; // UTC ISO string
  priceUsd: number;
  secondaryPriceUsd?: number | null;
  secondaryPriceSource?: string | null;
  verifiedLiquiditySplit?: boolean;
  priceChange1hPct: number;
  priceChange6hPct?: number | null;
  priceChange24hPct: number;
  priceChange7dPct?: number | null;
  volume1hUsd?: number | null;
  volume24hUsd: number;
  liquidityUsd: number;
  marketCapUsd: number;
  fdvUsd: number;
  buys24h?: number | null;
  sells24h?: number | null;
  holderConcentrationPct?: number | null;
  unlockRiskScore?: number | null; // 0 (safe) to 100 (extreme dilution)
  securityRiskScore: number; // 0 (safe) to 100 (critical honeypot/rug)
  securityAuditStatus?: SecurityAuditStatus; // VERIFIED | UNVERIFIED | FAILED
  isHoneypot?: boolean | null;
  buyTaxPct?: number | null;
  sellTaxPct?: number | null;
  candleCloses?: number[];
  candleLows?: number[];
  candleHighs?: number[];
  candleVolumes?: number[];
  candleSource?: string;
  verifiedCatalystNotes?: VerifiedCatalyst[];
  verifiedExchangeListings?: string[];
  provenance: Record<string, FieldProvenance>;
  discoveryOrigin: 'DEXSCREENER_BOOST' | 'DEXSCREENER_PROFILE' | 'DEXSCREENER_SEARCH' | 'WATCHLIST';
}

export interface GermSnapshot {
  id: string; // `${runId}_${tokenId}`
  runId: string;
  tokenId: string;
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string;
  pairAddress: string;
  quoteSymbol: string;
  dexId: string;
  pairUrl?: string;
  discoveryOrigin: RawTokenCandidate['discoveryOrigin'];
  fetchedAt: string; // UTC ISO
  expiresAt: string; // UTC ISO
  priceUsd: number;
  secondaryPriceUsd: number | null;
  sourceDivergencePct: number | null;
  priceChange1hPct: number;
  priceChange24hPct: number;
  priceChange7dPct: number | null;
  volume24hUsd: number;
  liquidityUsd: number;
  marketCapUsd: number;
  fdvUsd: number;
  holderConcentrationPct: number | null;
  unlockRiskScore: number | null;
  securityRiskScore: number;
  securityAuditStatus?: SecurityAuditStatus;
  quantScore: number; // 0-100
  quantBreakdown: QuantBreakdown;
  qualScore: number; // 0-100
  compositeScore: number; // 0-100
  rank: number | null; // 1..N for QUALIFIED only
  status: SnapshotStatus;
  disqualificationReasons: string[];
  antiFloodFlags: string[];
  tradePlan: TradePlan;
  groundedNarrative: GroundedNarrative;
  provenance: Record<string, FieldProvenance>;
  verifiedExchangeListings: string[];
}

export interface ScanRun {
  runId: string;
  startedAt: string; // UTC ISO
  completedAt: string | null; // UTC ISO
  expiresAt: string; // UTC ISO
  status: ScanRunStatus;
  trigger: 'SCHEDULED' | 'MANUAL';
  config: ScanConfig;
  sourceHealth: Record<string, SourceHealthEntry>;
  macroRegime?: MacroRegimeSnapshot | null;
  universeCount: number;
  qualifiedCount: number;
  watchCount: number;
  conflictedCount: number;
  disqualifiedCount: number;
  topSymbol: string | null;
  errorMessage?: string | null;
}

export interface AlertDelivery {
  alertId: string;
  dedupKey: string; // `${runId}_${tokenId}_${tier}`
  runId: string;
  tokenId: string;
  symbol: string;
  tier: AlertTier;
  channel: AlertChannel;
  payloadHash: string;
  payloadPreview: string;
  deliveryStatus: AlertDeliveryStatus;
  errorMessage?: string | null;
  createdAt: string; // UTC ISO
  deliveredAt?: string | null; // UTC ISO
}
