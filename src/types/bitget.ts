export interface BitgetCredentials {
  apiKey: string;
  secretKey: string;
  passphrase: string;
  sessionToken?: string;
  maskedKey?: string;
  environment: 'live' | 'demo';
  label?: string;
  isConfigured: boolean;
  permissions?: {
    read: boolean;
    trade: boolean;
    withdraw: boolean; // Must be false for high security
  };
  ipWhitelisted?: boolean;
  lastVerified?: number;
}

export interface BitgetAccountBalance {
  coin: string;
  available: number;
  frozen: number;
  usdValue: number;
}

export interface BitgetSecurityAudit {
  withdrawalPermissionDisabled: boolean; // Critical security check
  ipWhitelistConfigured: boolean;
  hmacSignatureValid: boolean;
  timestampDriftMs: number;
  circuitBreakerStatus: 'ARMED' | 'TRIGGERED' | 'DISARMED';
  dailyDrawdownPct: number;
  dailyMaxLossLimitPct: number;
  maxPositionSizeUsd: number;
  slippageTolerancePct: number;
  oraclePriceDeviationGuard: boolean;
  securityScore: number; // 0 - 100
}

export interface BitgetOrder {
  id: string;
  clientOid: string;
  symbol: string; // e.g. "VIRTUALUSDT"
  ticker: string;
  side: 'buy' | 'sell';
  orderType: 'limit' | 'market';
  price: number;
  size: number;
  totalUsd: number;
  status: 'filled' | 'open' | 'cancelled' | 'rejected';
  isRealAccount?: boolean;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  takeProfit2Price?: number;
  timestamp: number;
  filledAt?: number;
  feeUsd?: number;
  goldenGermId?: string;
  triggerReason?: string;
  txHashSimulated?: string;
}

export interface BitgetBotRule {
  enabled: boolean;
  mode: 'autonomous' | 'semi_auto'; // semi_auto requires 1-click confirmation
  minAsymmetricScore: number; // e.g. 90
  allocationType: 'fixed_usd' | 'percent_balance';
  allocationValue: number; // e.g. 5% or 250 USD
  maxSingleTradeUsd: number; // e.g. $1,000 max
  dailyLossLimitPct: number; // e.g. 5.0%
  slippageTolerancePct: number; // e.g. 1.5%
  stopLossPct: number; // e.g. -15%
  takeProfit1Pct: number; // e.g. +100% (2x)
  takeProfit2Pct: number; // e.g. +400% (5x)
  takeProfit3Pct: number; // e.g. +900% (10x moonbag)
  requirePassedSecurityAudit: boolean;
  requireWhaleFlowPositive: boolean;
  allowedChains: string[];
}

export interface BitgetTickerInfo {
  symbol: string;
  ticker: string;
  lastPr: number;
  bidPr: number;
  askPr: number;
  high24h: number;
  low24h: number;
  baseVolume: number;
  quoteVolume: number;
  change24h: number;
  change24hPct: number;
  isAvailableOnBitget: boolean;
}

export interface BitgetExecutionLog {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warning' | 'error' | 'security';
  message: string;
  symbol?: string;
  details?: Record<string, any>;
  hmacSignatureTruncated?: string;
}

export interface BitgetConnectionStatus {
  status: 'connected' | 'checking' | 'sandbox' | 'disconnected' | 'error';
  latencyMs: number;
  environment: 'live' | 'demo';
  serverTime?: number;
  clientServerDriftMs?: number;
  antiReplayTolerancePassed?: boolean;
  message?: string;
  lastChecked: number;
}
