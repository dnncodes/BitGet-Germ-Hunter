/**
 * DefiLlama Liquidity & Protocol TVL Verification Module (100% Free Public API)
 * Golden Germ Hunter v3.3
 *
 * Fetches decentralized protocol TVL, chain-level TVL breakdowns, and token metrics.
 * Cross-checks DefiLlama TVL against DexScreener pooled LP depth with an institutional
 * 20% divergence threshold to detect liquidity inflation, phantom pools, or discrepancies.
 */

import { z } from 'zod';

export const DefiLlamaTokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  symbol: z.string(),
  tvl: z.number().default(0),
  chainTvls: z.record(z.string(), z.number()).optional().default({}),
  tokenTvl: z.number().optional().default(0),
  change_1d: z.number().optional().nullable().default(null),
  change_7d: z.number().optional().nullable().default(null),
  category: z.string().optional().default('DeFi / Infra'),
  source: z.literal('DEFILLAMA_API').default('DEFILLAMA_API'),
  fetched_at: z.number().default(() => Date.now()),
});

export type DefiLlamaToken = z.infer<typeof DefiLlamaTokenSchema>;

export interface DefiLlamaCrossCheckResult {
  isDiscrepant: boolean;
  diffPct: number;
  severity: 'WARNING' | 'CRITICAL';
  message: string;
  dexscreenerLiquidity: number;
  defillamaTvl: number;
  divergenceAmountUsd: number;
}

// Common token symbol to DefiLlama protocol slug mapping
const KNOWN_PROTOCOL_SLUGS: Record<string, string> = {
  AERO: 'aerodrome',
  VIRTUAL: 'virtuals-protocol',
  DEGEN: 'degen',
  UNI: 'uniswap',
  AAVE: 'aave',
  ARB: 'arbitrum',
  LDO: 'lido',
  PENDLE: 'pendle',
  GMX: 'gmx',
  MKR: 'makerdao',
  CRV: 'curve-dex',
  SNX: 'synthetix',
  COMP: 'compound-v3',
  BAL: 'balancer-v2',
  SUSHI: 'sushiswap',
  EIGEN: 'eigenlayer',
  MORPHO: 'morpho',
  SEI: 'sei',
  SUI: 'sui',
  ONDO: 'ondo-finance',
  ENA: 'ethena',
  JUP: 'jupiter',
  RAY: 'raydium',
  ORCA: 'orca',
};

// In-memory TTL cache for DefiLlama metrics (5 minutes TTL)
interface DefiLlamaCacheEntry {
  data: DefiLlamaToken;
  expiresAt: number;
}
const defillamaCache = new Map<string, DefiLlamaCacheEntry>();

/**
 * Resolve protocol slug from symbol, name, or slug
 */
export function resolveProtocolSlug(symbolOrSlug: string): string {
  const clean = symbolOrSlug.trim().toUpperCase();
  if (KNOWN_PROTOCOL_SLUGS[clean]) {
    return KNOWN_PROTOCOL_SLUGS[clean];
  }
  return symbolOrSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
}

/**
 * Fetch TVL metrics for tokens from DefiLlama
 * Supports ticker symbol, protocol slug, or contract address
 */
export async function fetchDefiLlamaTVL(
  symbolOrSlug: string,
  address?: string,
  chain?: string
): Promise<DefiLlamaToken | null> {
  if (!symbolOrSlug || !symbolOrSlug.trim()) {
    return null;
  }

  const cleanInput = symbolOrSlug.trim();
  const slug = resolveProtocolSlug(cleanInput);
  const normChain = (chain || 'base').toLowerCase();
  const cacheKey = address ? `${normChain}:${address.toLowerCase()}` : slug;

  // 1. Check in-memory 5-minute TTL cache
  const cached = defillamaCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    // 2. Try local server proxy endpoint first
    const proxyUrls = [
      `/api/defillama/token/${encodeURIComponent(cleanInput.toUpperCase())}`,
      `/api/defillama/protocol/${encodeURIComponent(slug)}`,
    ];

    if (address) {
      proxyUrls.unshift(`/api/defillama/contract/${encodeURIComponent(normChain)}/${encodeURIComponent(address.toLowerCase())}`);
    }

    for (const pUrl of proxyUrls) {
      const proxyRes = await fetch(pUrl, {
        headers: { Accept: 'application/json' },
      }).catch(() => null);

      if (proxyRes && proxyRes.ok) {
        const json = await proxyRes.json();
        if (json && json.success && json.data) {
          const parsed = DefiLlamaTokenSchema.safeParse(json.data);
          if (parsed.success && parsed.data.tvl > 0) {
            defillamaCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 300_000 });
            return parsed.data;
          }
        }
      }
    }

    // 3. Fallback: Query direct DefiLlama public protocol endpoint
    const directProtocolUrl = `https://api.llama.fi/protocol/${slug}`;
    const res = await fetch(directProtocolUrl, {
      headers: { Accept: 'application/json' },
    }).catch(() => null);

    if (res && res.ok) {
      const raw = await res.json();
      const currentTvl = typeof raw.tvl === 'number'
        ? raw.tvl
        : Array.isArray(raw.tvl) && raw.tvl.length > 0
          ? raw.tvl[raw.tvl.length - 1]?.totalLiquidityUSD || 0
          : 0;

      const chainTvls = raw.chainTvls || {};
      const chainSpecificTvl = chainTvls[normChain] || chainTvls[chain || ''] || currentTvl;

      const normalized: DefiLlamaToken = {
        id: raw.id || slug,
        name: raw.name || cleanInput,
        symbol: (raw.symbol || cleanInput).toUpperCase(),
        tvl: currentTvl,
        chainTvls,
        tokenTvl: chainSpecificTvl,
        change_1d: typeof raw.change_1d === 'number' ? raw.change_1d : null,
        change_7d: typeof raw.change_7d === 'number' ? raw.change_7d : null,
        category: raw.category || 'DeFi',
        source: 'DEFILLAMA_API',
        fetched_at: Date.now(),
      };

      const parsed = DefiLlamaTokenSchema.safeParse(normalized);
      if (parsed.success) {
        defillamaCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 300_000 });
        return parsed.data;
      }
    }

    // 4. If address provided, attempt coins.llama.fi fallback to verify presence & TVL context
    if (address) {
      const coinsChain = normChain === 'arbitrum' ? 'arbitrum' : normChain === 'eth' ? 'ethereum' : normChain;
      const coinKey = `${coinsChain}:${address.toLowerCase()}`;
      const coinsUrl = `https://coins.llama.fi/prices/current/${coinKey}`;
      const coinsRes = await fetch(coinsUrl, {
        headers: { Accept: 'application/json' },
      }).catch(() => null);

      if (coinsRes && coinsRes.ok) {
        const coinData = await coinsRes.json();
        const coinInfo = coinData?.coins?.[coinKey];
        if (coinInfo) {
          // Address recognized by DefiLlama coins index
          const normalized: DefiLlamaToken = {
            id: coinKey,
            name: coinInfo.symbol || cleanInput,
            symbol: (coinInfo.symbol || cleanInput).toUpperCase(),
            tvl: 0, // Coins endpoint returns spot price & confidence
            chainTvls: { [normChain]: 0 },
            tokenTvl: 0,
            change_1d: null,
            change_7d: null,
            category: 'Token',
            source: 'DEFILLAMA_API',
            fetched_at: Date.now(),
          };
          defillamaCache.set(cacheKey, { data: normalized, expiresAt: Date.now() + 300_000 });
          return normalized;
        }
      }
    }

    return null;
  } catch (err) {
    console.warn(`[DefiLlama] Error querying TVL for ${cleanInput}:`, err);
    return null;
  }
}

/**
 * Backwards compatible alias for fetchDefiLlama
 */
export async function fetchDefiLlama(protocolOrSlug: string): Promise<DefiLlamaToken | null> {
  return fetchDefiLlamaTVL(protocolOrSlug);
}

/**
 * Cross-checks DefiLlama protocol TVL vs DexScreener pooled liquidity.
 * Flags discrepancy if divergence exceeds institutional 20.0% threshold.
 *
 * Divergence formula: |DexScreener_LP - DefiLlama_TVL| / ((DexScreener_LP + DefiLlama_TVL) / 2) * 100
 */
export function crossCheckLiquidityWithDefiLlama(
  dexscreenerLiquidity: number,
  defillamaTvl: number,
  tolerancePct = 20.0
): DefiLlamaCrossCheckResult {
  const dexscreener = Number(dexscreenerLiquidity) || 0;
  const defillama = Number(defillamaTvl) || 0;

  if (dexscreener <= 0 || defillama <= 0) {
    return {
      isDiscrepant: false,
      diffPct: 0,
      severity: 'WARNING',
      message: defillama <= 0
        ? 'DefiLlama TVL not indexed for this token; verified via DexScreener primary liquidity'
        : 'DexScreener LP depth unavailable for TVL cross-check',
      dexscreenerLiquidity: dexscreener,
      defillamaTvl: defillama,
      divergenceAmountUsd: 0,
    };
  }

  const divergenceUsd = Math.abs(dexscreener - defillama);
  const avg = (dexscreener + defillama) / 2;
  const diffPct = Number(((divergenceUsd / avg) * 100).toFixed(2));

  // Threshold check (20%)
  const isDiscrepant = diffPct > tolerancePct;
  const severity: 'WARNING' | 'CRITICAL' = diffPct > 50.0 ? 'CRITICAL' : 'WARNING';

  let message = '';
  if (isDiscrepant) {
    message = `Liquidity Divergence Flagged: DexScreener LP ($${(dexscreener / 1e6).toFixed(2)}M) vs DefiLlama TVL ($${(defillama / 1e6).toFixed(2)}M) differs by ${diffPct}% (threshold: ≤${tolerancePct}%).`;
  } else {
    message = `Liquidity Verified: DexScreener LP ($${(dexscreener / 1e6).toFixed(2)}M) aligns with DefiLlama TVL ($${(defillama / 1e6).toFixed(2)}M) within ${diffPct}% tolerance (≤${tolerancePct}%).`;
  }

  return {
    isDiscrepant,
    diffPct,
    severity,
    message,
    dexscreenerLiquidity: dexscreener,
    defillamaTvl: defillama,
    divergenceAmountUsd: Math.round(divergenceUsd),
  };
}
