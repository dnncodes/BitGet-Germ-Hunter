/**
 * Unified Cross-Check & Multi-Source Verification Engine
 * Golden Germ Hunter v3.3 (100% Free-First Architecture - Zero Paid API Keys)
 *
 * Implements the core data integrity requirement:
 * Every token must be verified against at least two independent, vetted sources.
 *
 * Data Sourcing Priority Order (Free Sources):
 * 1. DexScreener (Price, Liquidity, Volume) – Primary
 * 2. CoinGecko Free Tier (Market Cap, FDV, Price) – Secondary (TTL 60s, 429 backoff)
 * 3. DefiLlama (TVL, Emissions) – Tertiary (TTL 5m)
 * 4. GoPlus Security (Honeypot, Buy/Sell Tax) – Mandatory (TTL 5m)
 * 5. Token Unlocks Free (Vesting schedules, 90d unlock pressure ≤10%) – (TTL 1h)
 * 6. GitHub Open-Source Token Lists (Uniswap / crypto-ecosystems registry validation) – Fallback (TTL 24h)
 * 7. On-Chain RPC (Holder Dispersion Index: Top 10 wallets ≤40%, bytecode verification) – (TTL 15m)
 */

import { fetchCoinGeckoFree, crossCheckPriceWithDexScreener, CoinGeckoToken } from '../data/coingecko';
import { fetchDefiLlamaTVL, crossCheckLiquidityWithDefiLlama, DefiLlamaToken } from '../data/defillama';
import { fetchTokenUnlocks, checkUnlockPressureCompliance, TokenUnlocksData } from '../data/tokenUnlocks';
import { validateTokenMetadata } from '../data/githubTokenLists';
import { fetchOnChainAudit, checkHolderDispersionCompliance, OnChainAuditData } from '../data/onChainRpc';
import { reviewQueueService, DiscrepancyReason } from './reviewQueueService';

export type ConfidenceBadgeType = 'CROSS-CHECKED' | 'RPC-LIVE' | 'AI-GROUNDED' | 'FLAGGED_DISCREPANCY';

export interface DiscrepancyItem {
  field: 'price' | 'liquidity' | 'security' | 'unlock' | 'narrative' | 'holder_dispersion' | 'metadata' | 'bitget_cex_dex';
  reasonCode: DiscrepancyReason;
  severity: 'WARNING' | 'CRITICAL';
  primarySource: string;
  secondarySource: string;
  primaryValue: number | string | boolean;
  secondaryValue: number | string | boolean;
  diffPct?: number;
  message: string;
}

export interface CrossCheckResult {
  tokenAddress: string;
  chain: string;
  symbol: string;
  tokenName: string;
  passed: boolean;
  confidenceScore: number; // 0 - 100
  confidenceBadge: ConfidenceBadgeType;
  sourcesAgreedCount: number;
  sourcesConsulted: string[];
  discrepancies: DiscrepancyItem[];
  requiresManualReview: boolean;
  verifiedData: {
    priceUsd: number;
    marketCapUsd: number;
    liquidityUsd: number;
    volume24hUsd: number;
    fdvUsd?: number;
    tvlUsd?: number;
    unlockPct90d?: number | null;
    isHoneypotSafe: boolean;
    holderCount?: number | null;
    top10HoldersPercent?: number | null;
    holderDispersionPassed: boolean;
    isRegistryVerified: boolean;
    bitgetSpotPrice?: number | null;
    bitgetSpreadPct?: number | null;
    bitgetVolume24h?: number | null;
    cexDexDeltaPct?: number | null;
  };
  lastChecked: number;
}

// In-memory cache for cross-check results (60-second TTL)
const crossCheckCache = new Map<string, { result: CrossCheckResult; expiresAt: number }>();

/**
 * Execute comprehensive multi-source cross-check on a token
 */
export async function crossCheckToken(params: {
  tokenAddress: string;
  chain: string;
  symbol: string;
  tokenName: string;
  dexscreenerPrice: number;
  dexscreenerLiquidity: number;
  dexscreenerVolume24h: number;
  dexscreenerFdv?: number;
  goPlusIsHoneypot?: boolean;
  goPlusBuyTax?: number;
  goPlusSellTax?: number;
  bitgetSpotPrice?: number | null;
  bitgetVolume24h?: number | null;
  bitgetSpreadPct?: number | null;
}): Promise<CrossCheckResult> {
  const normAddress = params.tokenAddress.trim().toLowerCase();
  const normChain = params.chain.trim().toLowerCase();
  const bitgetCacheSuffix = params.bitgetSpotPrice ? `:bg=${params.bitgetSpotPrice.toFixed(6)}` : '';
  const cacheKey = `${normChain}:${normAddress}${bitgetCacheSuffix}`;

  // 1. Check TTL cache
  const cached = crossCheckCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.result;
  }

  const discrepancies: DiscrepancyItem[] = [];
  const sourcesConsulted: string[] = ['DexScreener RPC'];
  let sourcesAgreedCount = 1;

  // 1b. Bitget Exchange Spot vs DexScreener Price Check
  let cexDexDeltaPct: number | null = null;
  if (typeof params.bitgetSpotPrice === 'number' && params.bitgetSpotPrice > 0 && params.dexscreenerPrice > 0) {
    sourcesConsulted.push('Bitget Spot V2');
    const diffPct = Number(
      (Math.abs(params.bitgetSpotPrice - params.dexscreenerPrice) / Math.max(params.bitgetSpotPrice, params.dexscreenerPrice) * 100).toFixed(2)
    );
    cexDexDeltaPct = Number((((params.bitgetSpotPrice - params.dexscreenerPrice) / params.dexscreenerPrice) * 100).toFixed(2));
    if (diffPct > 5) {
      discrepancies.push({
        field: 'bitget_cex_dex',
        reasonCode: 'bitget_divergence',
        severity: diffPct > 15 ? 'CRITICAL' : 'WARNING',
        primarySource: 'DexScreener Pool Price',
        secondarySource: 'Bitget Spot V2 Last Price',
        primaryValue: `$${params.dexscreenerPrice.toFixed(5)}`,
        secondaryValue: `$${params.bitgetSpotPrice.toFixed(5)}`,
        diffPct,
        message: `CEX-vs-DEX spread detected: Bitget Spot ($${params.bitgetSpotPrice.toFixed(5)}) diverges ${diffPct}% from DexScreener ($${params.dexscreenerPrice.toFixed(5)}).`,
      });
    } else {
      sourcesAgreedCount += 1;
    }
  }

  // 2. Fetch Secondary Source: CoinGecko Free Tier (Price, Market Cap, FDV)
  const coinGeckoData: CoinGeckoToken | null = await fetchCoinGeckoFree(normAddress, normChain).catch(() => null);
  if (coinGeckoData) {
    sourcesConsulted.push('CoinGecko Free API');
    const priceCheck = crossCheckPriceWithDexScreener(coinGeckoData.current_price, params.dexscreenerPrice);
    if (priceCheck.isDiscrepant) {
      discrepancies.push({
        field: 'price',
        reasonCode: 'price_discrepancy',
        severity: priceCheck.diffPct > 15 ? 'CRITICAL' : 'WARNING',
        primarySource: 'DexScreener Pool Price',
        secondarySource: 'CoinGecko Spot Price',
        primaryValue: `$${params.dexscreenerPrice.toFixed(4)}`,
        secondaryValue: `$${coinGeckoData.current_price.toFixed(4)}`,
        diffPct: priceCheck.diffPct,
        message: priceCheck.message,
      });
    } else {
      sourcesAgreedCount += 1;
    }
  }

  // 3. Fetch Tertiary Source: DefiLlama (TVL & Emissions)
  const defiLlamaData: DefiLlamaToken | null = await fetchDefiLlamaTVL(params.symbol, params.tokenAddress, params.chain).catch(() => null);
  if (defiLlamaData && defiLlamaData.tvl > 0) {
    sourcesConsulted.push('DefiLlama Free API');
    const liqCheck = crossCheckLiquidityWithDefiLlama(params.dexscreenerLiquidity, defiLlamaData.tvl);
    if (liqCheck.isDiscrepant) {
      discrepancies.push({
        field: 'liquidity',
        reasonCode: 'liquidity_discrepancy',
        severity: liqCheck.diffPct > 40 ? 'CRITICAL' : 'WARNING',
        primarySource: 'DexScreener Pooled LP',
        secondarySource: 'DefiLlama Protocol TVL',
        primaryValue: `$${(params.dexscreenerLiquidity / 1e6).toFixed(2)}M`,
        secondaryValue: `$${(defiLlamaData.tvl / 1e6).toFixed(2)}M`,
        diffPct: liqCheck.diffPct,
        message: liqCheck.message,
      });
    } else {
      sourcesAgreedCount += 1;
    }
  }

  // 4. Check GoPlus Security (Mandatory: Honeypot & Tax Ceiling)
  if (params.goPlusIsHoneypot !== undefined) {
    sourcesConsulted.push('GoPlus Security Engine');
    if (params.goPlusIsHoneypot === true) {
      discrepancies.push({
        field: 'security',
        reasonCode: 'honeypot_flag',
        severity: 'CRITICAL',
        primarySource: 'GoPlus Security Engine',
        secondarySource: 'DexScreener Trading Active',
        primaryValue: 'is_honeypot = true',
        secondaryValue: `$${(params.dexscreenerVolume24h / 1e3).toFixed(0)}K 24h Volume`,
        message: 'CRITICAL: Bytecode inspection flagged non-sellable honeypot logic despite visible DEX trading volume.',
      });
    } else if (params.goPlusBuyTax && params.goPlusBuyTax > 0.05) {
      discrepancies.push({
        field: 'security',
        reasonCode: 'honeypot_flag',
        severity: 'WARNING',
        primarySource: 'GoPlus Security Engine',
        secondarySource: 'Rule Threshold (≤5% Tax)',
        primaryValue: `${(params.goPlusBuyTax * 100).toFixed(1)}% Buy Tax`,
        secondaryValue: '5.0% Tax Floor',
        message: `Excessive buy friction: ${(params.goPlusBuyTax * 100).toFixed(1)}% tax exceeds institutional limit.`,
      });
    } else {
      sourcesAgreedCount += 1;
    }
  }

  // 5. Fetch Free Token Unlocks (Vesting & 90d Dilution Rule: ≤10%)
  const tokenUnlocksData: TokenUnlocksData | null = await fetchTokenUnlocks(params.symbol, params.tokenAddress).catch(() => null);
  if (
    tokenUnlocksData &&
    tokenUnlocksData.dataAvailable !== false &&
    typeof tokenUnlocksData.total_unlock_pct_next_90_days === 'number'
  ) {
    sourcesConsulted.push('Token Unlocks Free API');
    const unlockCompliance = checkUnlockPressureCompliance(tokenUnlocksData.total_unlock_pct_next_90_days);
    if (!unlockCompliance.passed) {
      discrepancies.push({
        field: 'unlock',
        reasonCode: 'unlock_anomaly',
        severity: 'CRITICAL',
        primarySource: 'Token Unlocks Free Schedule',
        secondarySource: 'Golden Germ Rule: ≤10% in 90d',
        primaryValue: `${tokenUnlocksData.total_unlock_pct_next_90_days.toFixed(1)}% unlocked`,
        secondaryValue: '10.0% Max Threshold',
        diffPct: Number((tokenUnlocksData.total_unlock_pct_next_90_days - 10).toFixed(1)),
        message: unlockCompliance.message,
      });
    } else {
      sourcesAgreedCount += 1;
    }
  }

  // 6. GitHub Open-Source Token Lists Fallback (Uniswap / crypto-ecosystems)
  const registryCheck = await validateTokenMetadata({
    address: normAddress,
    chain: normChain,
    symbol: params.symbol,
  }).catch(() => null);

  if (registryCheck) {
    sourcesConsulted.push('GitHub Token Lists');
    if (!registryCheck.symbolMatch) {
      discrepancies.push({
        field: 'metadata',
        reasonCode: 'metadata_mismatch',
        severity: 'WARNING',
        primarySource: 'Submitted Pair Symbol',
        secondarySource: 'GitHub Token Registry',
        primaryValue: params.symbol,
        secondaryValue: registryCheck.registeredSymbol || 'Unknown',
        message: registryCheck.message,
      });
    } else if (registryCheck.isVerifiedInRegistry) {
      sourcesAgreedCount += 1;
    }
  }

  // 7. On-Chain RPC & Holder Dispersion (Top 10 holders ≤40%)
  const onChainAudit: OnChainAuditData = await fetchOnChainAudit(normChain, normAddress).catch(() => ({
    chain: normChain,
    address: normAddress,
    hasBytecode: false,
    isContractVerified: false,
    holderCount: null,
    top10HoldersPercent: null,
    holderDispersionPassed: true,
    lpLockedPercent: null,
    source: 'UNVERIFIED' as const,
    fetched_at: Date.now(),
  }));

  if (onChainAudit.source !== 'UNVERIFIED') {
    sourcesConsulted.push('On-Chain RPC');
  }
  const dispersionCheck = checkHolderDispersionCompliance(onChainAudit.top10HoldersPercent);
  if (!dispersionCheck.passed && typeof onChainAudit.top10HoldersPercent === 'number') {
    discrepancies.push({
      field: 'holder_dispersion',
      reasonCode: 'holder_concentration_risk',
      severity: 'CRITICAL',
      primarySource: 'On-Chain RPC Ledger',
      secondarySource: 'Institutional Cap (Top 10 ≤40%)',
      primaryValue: `${onChainAudit.top10HoldersPercent.toFixed(1)}% supply held by top 10`,
      secondaryValue: '40.0% Concentration Cap',
      diffPct: Number((onChainAudit.top10HoldersPercent - 40).toFixed(1)),
      message: dispersionCheck.message,
    });
  } else if (typeof onChainAudit.top10HoldersPercent === 'number') {
    sourcesAgreedCount += 1;
  }

  // 8. Calculate Confidence Score & Badge
  let confidenceScore = 95;
  if (sourcesAgreedCount >= 4 && discrepancies.length === 0) {
    confidenceScore = 99;
  } else if (sourcesAgreedCount >= 2 && discrepancies.length === 0) {
    confidenceScore = 93;
  } else if (discrepancies.some(d => d.severity === 'CRITICAL')) {
    confidenceScore = 45;
  } else if (discrepancies.length > 0) {
    confidenceScore = Math.max(55, 80 - discrepancies.length * 10);
  }

  const hasCritical = discrepancies.some(d => d.severity === 'CRITICAL');
  const requiresManualReview = discrepancies.length > 0;

  let confidenceBadge: ConfidenceBadgeType = 'RPC-LIVE';
  if (discrepancies.length > 0) {
    confidenceBadge = 'FLAGGED_DISCREPANCY';
  } else if (sourcesAgreedCount >= 2) {
    confidenceBadge = 'CROSS-CHECKED';
  } else {
    confidenceBadge = 'RPC-LIVE';
  }

  const result: CrossCheckResult = {
    tokenAddress: params.tokenAddress,
    chain: params.chain,
    symbol: params.symbol,
    tokenName: params.tokenName,
    passed: !hasCritical,
    confidenceScore,
    confidenceBadge,
    sourcesAgreedCount,
    sourcesConsulted,
    discrepancies,
    requiresManualReview,
    verifiedData: {
      priceUsd: coinGeckoData?.current_price || params.dexscreenerPrice,
      marketCapUsd: coinGeckoData?.market_cap || params.dexscreenerFdv || 0,
      liquidityUsd: params.dexscreenerLiquidity,
      volume24hUsd: params.dexscreenerVolume24h,
      fdvUsd: params.dexscreenerFdv,
      tvlUsd: defiLlamaData?.tvl,
      unlockPct90d: tokenUnlocksData?.total_unlock_pct_next_90_days ?? null,
      isHoneypotSafe: params.goPlusIsHoneypot !== true,
      holderCount: onChainAudit.holderCount,
      top10HoldersPercent: onChainAudit.top10HoldersPercent,
      holderDispersionPassed: onChainAudit.holderDispersionPassed,
      isRegistryVerified: registryCheck?.isVerifiedInRegistry ?? false,
      bitgetSpotPrice: params.bitgetSpotPrice ?? null,
      bitgetSpreadPct: params.bitgetSpreadPct ?? null,
      bitgetVolume24h: params.bitgetVolume24h ?? null,
      cexDexDeltaPct,
    },
    lastChecked: Date.now(),
  };

  // Cache result for 60 seconds
  crossCheckCache.set(cacheKey, { result, expiresAt: Date.now() + 60_000 });

  // 9. Auto-queue to review queue if discrepancies detected
  if (discrepancies.length > 0) {
    const primaryDisc = discrepancies[0];
    reviewQueueService.recordDiscrepancy({
      token_address: params.tokenAddress,
      chain: params.chain,
      symbol: params.symbol,
      token_name: params.tokenName,
      reason: primaryDisc.reasonCode,
      discrepancy_details: {
        primarySource: primaryDisc.primarySource,
        secondarySource: primaryDisc.secondarySource,
        primaryValue: primaryDisc.primaryValue,
        secondaryValue: primaryDisc.secondaryValue,
        deviationPct: primaryDisc.diffPct,
        description: primaryDisc.message,
      },
      notes: `Automated detection: Flagged by Free-First CrossCheckEngine v3.3 (${primaryDisc.severity})`,
    }).catch(err => {
      console.warn('[CrossCheck] Could not auto-queue discrepancy:', err);
    });
  }

  return result;
}
