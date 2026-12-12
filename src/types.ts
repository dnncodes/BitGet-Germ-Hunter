export interface KeyLevels {
  support: number;
  resistance: number;
}

export interface Indicators {
  rsi: number;
  macd: string;
  volume_spike: string;
}

export interface TechnicalAnalysis {
  timeframe: string;
  trend: string;
  key_levels: KeyLevels;
  indicators: Indicators;
}

export interface OnChainMetrics {
  smart_money_flow: string;
  holder_growth: string;
  dev_wallet_activity: string;
  top_10_holder_concentration: string;
}

export interface Tokenomics {
  circulating_supply: number;
  unlocks_next_90_days: string;
  vc_private_sale_price: number;
  current_vs_ido: string;
}

export interface QualitativeAnalysis {
  narrative: string;
  problem_solved: string;
  team_credibility: string;
  catalyst_next_60_days: string;
  telegram_alpha_summary: string;
  red_flags: string;
}

export interface QuantitativeAnalysis {
  technical_analysis: TechnicalAnalysis;
  on_chain_metrics: OnChainMetrics;
  tokenomics: Tokenomics;
}

export interface EconomicReasoning {
  why_now: string;
  risk_reward: string;
  position_sizing: string;
}

export interface ActionPlan {
  recommendation: 'BUY' | 'WATCHLIST' | 'PASS';
  entry_zone: string;
  time_horizon: string;
  exchange: string;
}

export interface BitgetGermMarketSnapshot {
  listed: boolean;
  symbol: string;
  status?: string;
  lastPr?: number;
  bidPr?: number;
  askPr?: number;
  spreadPct?: number;
  high24h?: number;
  low24h?: number;
  baseVolume?: number;
  quoteVolume?: number;
  change24hPct?: number;
  pricePrecision?: number;
  quantityPrecision?: number;
  minTradeUSDT?: number;
  syncedAt?: number;
}

export interface GoldenGerm {
  id: string;
  token_name: string;
  ticker: string;
  contract_address: string;
  chain: string;
  current_price: number;
  market_cap: number;
  fdv: number;
  liquidity: number;
  dex_volume_24h?: number;
  lastUpdated?: number;
  QUALITATIVE_ANALYSIS: QualitativeAnalysis;
  QUANTITATIVE_ANALYSIS: QuantitativeAnalysis;
  ECONOMIC_REASONING: EconomicReasoning;
  ACTION: ActionPlan;
  source_links: string[];
  entry_date?: string;

  // Live Bitget Exchange Market Reflection
  bitget_market?: BitgetGermMarketSnapshot;
  
  // Cross-Source Verification (DefiLlama & CoinGecko Free Tier)
  tvl_crosscheck?: {
    defillama_tvl: number;
    dexscreener_liquidity: number;
    diff_pct: number;
    is_discrepant: boolean;
    severity?: 'WARNING' | 'CRITICAL';
    message: string;
    checked_at?: number;
  };
  coingecko_metrics?: {
    market_cap: number;
    volume_24h: number;
    fdv?: number | null;
    current_price: number;
    source: string;
    checked_at?: number;
  };

  // Elimination & Rule Verification Audit
  audit: {
    mc_passed: boolean;
    liquidity_passed: boolean;
    team_passed: boolean;
    unlock_passed: boolean;
    honeypot_safe: boolean;
    smart_money_signals_count: number;
    smart_money_signals: string[];
    asymmetric_score: number; // 1-100
    rank: number;
  };
  live_snapshot?: import('./engine/scanTypes').GermSnapshot;
}

export interface TelegramAlphaPost {
  id: string;
  channel: string;
  channel_url: string;
  date: string;
  title: string;
  category: 'Listing Rumor' | 'VC Backing' | 'Narrative Shift' | 'Airdrop/Testnet' | 'Whale Movement';
  sentiment: 'Bullish' | 'Very Bullish' | 'Neutral' | 'Warning';
  content: string;
  tags: string[];
}

export interface ScanFilter {
  chain: string;
  narrative: string;
  recommendation: string;
  minLiquidity: number;
  maxMarketCap: number;
  searchQuery: string;
}

export interface SocialSentimentData {
  ticker: string;
  name: string;
  score: number; // 0-100
  sentimentLabel: string;
  bullishPct: number;
  bearishPct: number;
  neutralPct: number;
  mentions24h: number;
  mentionsGrowth24h: number;
  twitterHandle: string;
  xSearchUrl: string;
  influencerSentiment: string;
  trendingKeywords: string[];
  topCTAccounts: string[];
  updatedAt: number;
}

export interface WhaleTransaction {
  id: string;
  type: 'BUY' | 'SELL';
  amountUsd: number;
  tokensAmount?: number;
  priceAtExecution?: number;
  wallet: string;
  walletFull?: string;
  walletLabel: string;
  timeAgo: string;
  timestamp: number;
  txHash: string;
  txHashFull?: string;
  explorerUrl?: string;
  dexName?: string;
  chain?: string;
}

export type WhaleDuration = 'hour' | 'day' | 'week' | 'month';

export interface WhaleActivityData {
  address: string;
  ticker: string;
  chain: string;
  currentPrice?: number;
  duration?: WhaleDuration;
  durationLabel?: string;
  durationHours?: number;
  minAmountUsd?: number;
  hasWhaleActivity: boolean;
  whaleScore: number;
  whaleTxCount1h?: number;
  whaleTxCount?: number;
  whaleNetFlow1h?: number;
  whaleNetFlow?: number;
  buyVolume1h?: number;
  buyVolume?: number;
  sellVolume1h?: number;
  sellVolume?: number;
  buyRatio: number;
  dexName?: string;
  pairAddress?: string;
  largestTx1h?: WhaleTransaction;
  largestTx?: WhaleTransaction;
  transactions: WhaleTransaction[];
  updatedAt: number;
}

export interface SparklinePoint {
  hour: string;
  timeLabel: string;
  price: number;
  rawPrice: number;
}

export interface TokenSparklineData {
  ticker: string;
  currentPrice: number;
  priceChange24h: number;
  minPrice: number;
  maxPrice: number;
  isPositive: boolean;
  points: SparklinePoint[];
}

export interface AuditHistoryEntry {
  id: string;
  scanDate: string;
  timeAgo: string;
  auditScore: number; // 0-1000, 0 = Safe
  safetyStatus: 'VERIFIED_SAFE' | 'LOW_RISK' | 'CAUTION' | 'CRITICAL';
  lpLockPct: number;
  lpLockDuration: string;
  isMintDisabled: boolean;
  isHoneyPot: boolean;
  buyTaxPct: number;
  sellTaxPct: number;
  multiSigSigners: string;
  triggerReason: string;
  keyFinding: string;
  auditedBy: string;
}

export interface WhaleAlertEvent {
  id: string;
  contractAddress: string;
  ticker: string;
  tokenName: string;
  chain: string;
  amountUsd: number;
  tokensAmount: number;
  wallet: string;
  walletLabel: string;
  txHash: string;
  timestamp: number;
  type: 'BUY';
}


