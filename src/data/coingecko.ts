/**
 * CoinGecko Secondary Verification Module (100% Free-Tier Architecture)
 * Golden Germ Hunter v3.3
 *
 * Fetches market cap, 24h volume, FDV, circulating supply, and spot prices from CoinGecko.
 * Features built-in exponential backoff (2s -> 4s -> 8s) with jitter for HTTP 429 rate limits.
 * Cross-checks against primary DexScreener RPC data with Zod response validation.
 */

import { z } from 'zod';

export const CoinGeckoFreeSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  current_price: z.number().default(0),
  market_cap: z.number().default(0),
  total_volume: z.number().default(0),
  fully_diluted_valuation: z.number().optional().nullable().default(null),
  price_change_percentage_24h: z.number().optional().nullable().default(null),
  circulating_supply: z.number().optional().nullable().default(null),
  total_supply: z.number().optional().nullable().default(null),
  source: z.literal('COINGECKO_API').default('COINGECKO_API'),
  fetched_at: z.number().default(() => Date.now()),
});

export const CoinGeckoTokenSchema = CoinGeckoFreeSchema;
export type CoinGeckoToken = z.infer<typeof CoinGeckoTokenSchema>;
export type CoinGeckoFreeData = z.infer<typeof CoinGeckoFreeSchema>;

// Chain mapping to CoinGecko platform IDs
export const PLATFORM_MAP: Record<string, string> = {
  ethereum: 'ethereum',
  eth: 'ethereum',
  base: 'base',
  arbitrum: 'arbitrum-one',
  arb: 'arbitrum-one',
  bsc: 'binance-smart-chain',
  binance: 'binance-smart-chain',
  polygon: 'polygon-pos',
  matic: 'polygon-pos',
  solana: 'solana',
  sol: 'solana',
  avalanche: 'avalanche',
  avax: 'avalanche',
  optimism: 'optimistic-ethereum',
  op: 'optimistic-ethereum',
};

// In-memory TTL cache to respect CoinGecko free-tier rate limits (60s TTL)
interface CacheEntry {
  data: CoinGeckoToken;
  expiresAt: number;
}
const coingeckoCache = new Map<string, CacheEntry>();

/**
 * Robust fetcher with exponential backoff handling HTTP 429 status codes
 */
export async function fetchWithExponentialBackoff(
  url: string,
  options: RequestInit = {},
  maxRetries = 3
): Promise<Response | null> {
  const backoffDelays = [2000, 4000, 8000];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          Accept: 'application/json',
          ...(options.headers || {}),
        },
      });

      if (res.status === 429) {
        if (attempt < maxRetries) {
          // Check for Retry-After header or calculate exponential backoff with jitter
          const retryAfterHeader = res.headers.get('retry-after');
          const delayFromHeader = retryAfterHeader ? parseInt(retryAfterHeader, 10) * 1000 : null;
          const baseDelay = delayFromHeader && !isNaN(delayFromHeader) && delayFromHeader > 0
            ? delayFromHeader
            : backoffDelays[Math.min(attempt, backoffDelays.length - 1)];
          const jitter = Math.floor(Math.random() * 400) - 200; // ±200ms jitter
          const actualDelay = Math.max(1000, baseDelay + jitter);

          console.warn(
            `[CoinGecko Free] 429 Rate Limit encountered. Executing backoff retry ${attempt + 1}/${maxRetries} after ${actualDelay}ms...`
          );
          await new Promise((resolve) => setTimeout(resolve, actualDelay));
          continue;
        } else {
          console.warn(`[CoinGecko Free] 429 Rate Limit persisted after ${maxRetries} retries. Returning null.`);
          return null;
        }
      }

      return res;
    } catch (err: any) {
      if (attempt < maxRetries) {
        const delay = backoffDelays[attempt] || 2000;
        console.warn(`[CoinGecko Free] Network error (${err?.message || 'failed'}). Retrying in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      return null;
    }
  }

  return null;
}

/**
 * Fetch free-tier token metrics (market cap, volume, FDV, price) from CoinGecko
 * Supports contract address, ticker symbol, or coin ID with 429 exponential backoff
 */
export async function fetchCoinGeckoFree(
  symbolOrAddress: string,
  chain: string = 'base'
): Promise<CoinGeckoToken | null> {
  if (!symbolOrAddress || !symbolOrAddress.trim()) {
    return null;
  }

  const cleanInput = symbolOrAddress.trim();
  const isContractAddress = cleanInput.startsWith('0x') || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleanInput);
  const normChain = chain.trim().toLowerCase();
  const platform = PLATFORM_MAP[normChain] || normChain;
  const cacheKey = `${platform}:${cleanInput.toLowerCase()}`;

  // 1. Check in-memory 60s TTL cache
  const cached = coingeckoCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    // 2. Try local server-side proxy first (bypasses browser CORS & aggregates requests)
    const proxyUrl = isContractAddress
      ? `/api/coingecko/contract/${platform}/${encodeURIComponent(cleanInput.toLowerCase())}`
      : `/api/coingecko/token/${encodeURIComponent(cleanInput.toUpperCase())}`;

    const proxyRes = await fetch(proxyUrl, {
      headers: { Accept: 'application/json' },
    }).catch(() => null);

    if (proxyRes && proxyRes.ok) {
      const json = await proxyRes.json();
      if (json && json.success && json.data) {
        const parsed = CoinGeckoFreeSchema.safeParse(json.data);
        if (parsed.success) {
          coingeckoCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 60_000 });
          return parsed.data;
        }
      }
    }

    // 3. Fallback: Direct CoinGecko public free API call with exponential backoff on 429
    let directUrl = '';
    if (isContractAddress) {
      directUrl = `https://api.coingecko.com/api/v3/coins/${platform}/contract/${encodeURIComponent(cleanInput.toLowerCase())}`;
    } else {
      directUrl = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(cleanInput.toLowerCase())}`;
    }

    let res = await fetchWithExponentialBackoff(directUrl);

    // If direct contract endpoint is 404 (common on newer DEX tokens), try simple price endpoint
    if ((!res || !res.ok) && isContractAddress) {
      const simplePriceUrl = `https://api.coingecko.com/api/v3/simple/token_price/${platform}?contract_addresses=${encodeURIComponent(cleanInput.toLowerCase())}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true`;
      const simpleRes = await fetchWithExponentialBackoff(simplePriceUrl);
      if (simpleRes && simpleRes.ok) {
        const simpleJson = await simpleRes.json();
        const addressKey = cleanInput.toLowerCase();
        const item = simpleJson[addressKey];
        if (item) {
          const normalized: CoinGeckoToken = {
            id: cleanInput,
            symbol: cleanInput.slice(0, 6).toUpperCase(),
            name: cleanInput,
            current_price: Number(item.usd) || 0,
            market_cap: Number(item.usd_market_cap) || 0,
            total_volume: Number(item.usd_24h_vol) || 0,
            fully_diluted_valuation: null,
            price_change_percentage_24h: null,
            circulating_supply: null,
            total_supply: null,
            source: 'COINGECKO_API',
            fetched_at: Date.now(),
          };
          coingeckoCache.set(cacheKey, { data: normalized, expiresAt: Date.now() + 60_000 });
          return normalized;
        }
      }
    }

    if (!res || !res.ok) {
      return null;
    }

    const raw = await res.json();

    const normalizedData: CoinGeckoToken = {
      id: raw.id || cleanInput,
      symbol: (raw.symbol || cleanInput).toUpperCase(),
      name: raw.name || cleanInput,
      current_price: typeof raw.market_data?.current_price?.usd === 'number' ? raw.market_data.current_price.usd : 0,
      market_cap: typeof raw.market_data?.market_cap?.usd === 'number' ? raw.market_data.market_cap.usd : 0,
      total_volume: typeof raw.market_data?.total_volume?.usd === 'number' ? raw.market_data.total_volume.usd : 0,
      fully_diluted_valuation: typeof raw.market_data?.fully_diluted_valuation?.usd === 'number' ? raw.market_data.fully_diluted_valuation.usd : null,
      price_change_percentage_24h: typeof raw.market_data?.price_change_percentage_24h === 'number' ? raw.market_data.price_change_percentage_24h : null,
      circulating_supply: typeof raw.market_data?.circulating_supply === 'number' ? raw.market_data.circulating_supply : null,
      total_supply: typeof raw.market_data?.total_supply === 'number' ? raw.market_data.total_supply : null,
      source: 'COINGECKO_API',
      fetched_at: Date.now(),
    };

    const parsed = CoinGeckoFreeSchema.safeParse(normalizedData);
    if (parsed.success) {
      coingeckoCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 60_000 });
      return parsed.data;
    }

    return null;
  } catch (err) {
    console.warn(`[CoinGecko Free] Error querying ${cleanInput}:`, err);
    return null;
  }
}

/**
 * Backwards compatible alias for fetchCoinGecko
 */
export async function fetchCoinGecko(address: string, chain: string): Promise<CoinGeckoToken | null> {
  return fetchCoinGeckoFree(address, chain);
}

/**
 * Query token metrics by ticker symbol from CoinGecko
 */
export async function fetchCoinGeckoBySymbol(symbol: string): Promise<CoinGeckoToken | null> {
  return fetchCoinGeckoFree(symbol);
}

/**
 * Cross-checks CoinGecko price vs DexScreener pool price.
 * Flags discrepancy if divergence exceeds 5.0%.
 */
export function crossCheckPriceWithDexScreener(
  coingeckoPrice: number,
  dexscreenerPrice: number,
  tolerancePct = 5.0
): {
  isDiscrepant: boolean;
  diffPct: number;
  message: string;
} {
  if (!coingeckoPrice || !dexscreenerPrice || coingeckoPrice <= 0 || dexscreenerPrice <= 0) {
    return {
      isDiscrepant: false,
      diffPct: 0,
      message: 'Insufficient price data for dual-source cross-check',
    };
  }

  const diff = Math.abs(coingeckoPrice - dexscreenerPrice);
  const avg = (coingeckoPrice + dexscreenerPrice) / 2;
  const diffPct = Number(((diff / avg) * 100).toFixed(2));

  const isDiscrepant = diffPct > tolerancePct;
  const message = isDiscrepant
    ? `Price discrepancy detected: DexScreener ($${dexscreenerPrice.toFixed(4)}) vs CoinGecko ($${coingeckoPrice.toFixed(4)}) deviates by ${diffPct}% (threshold: ${tolerancePct}%)`
    : `Prices verified across DexScreener and CoinGecko within ${diffPct}% tolerance (≤${tolerancePct}%)`;

  return {
    isDiscrepant,
    diffPct,
    message,
  };
}

/**
 * Cross-checks CoinGecko market cap vs DexScreener reported market cap / FDV.
 * Flags discrepancy if divergence exceeds 15.0%.
 */
export function crossCheckMarketCapWithDexScreener(
  coingeckoMc: number,
  dexscreenerMc: number,
  tolerancePct = 15.0
): {
  isDiscrepant: boolean;
  diffPct: number;
  message: string;
} {
  if (!coingeckoMc || !dexscreenerMc || coingeckoMc <= 0 || dexscreenerMc <= 0) {
    return {
      isDiscrepant: false,
      diffPct: 0,
      message: 'Market cap single-source verification (secondary data unavailable)',
    };
  }

  const diff = Math.abs(coingeckoMc - dexscreenerMc);
  const avg = (coingeckoMc + dexscreenerMc) / 2;
  const diffPct = Number(((diff / avg) * 100).toFixed(2));

  const isDiscrepant = diffPct > tolerancePct;
  const message = isDiscrepant
    ? `Market cap discrepancy: DexScreener ($${(dexscreenerMc / 1e6).toFixed(2)}M) vs CoinGecko ($${(coingeckoMc / 1e6).toFixed(2)}M) differs by ${diffPct}% (threshold: ${tolerancePct}%)`
    : `Market cap verified across DexScreener and CoinGecko within ${diffPct}% tolerance (≤${tolerancePct}%)`;

  return {
    isDiscrepant,
    diffPct,
    message,
  };
}

/**
 * Cross-checks CoinGecko 24h volume vs DexScreener 24h volume.
 * Flags discrepancy if divergence exceeds 30.0%.
 */
export function crossCheckVolumeWithDexScreener(
  coingeckoVol: number,
  dexscreenerVol: number,
  tolerancePct = 30.0
): {
  isDiscrepant: boolean;
  diffPct: number;
  message: string;
} {
  if (!coingeckoVol || !dexscreenerVol || coingeckoVol <= 0 || dexscreenerVol <= 0) {
    return {
      isDiscrepant: false,
      diffPct: 0,
      message: 'Volume single-source verification (secondary data unavailable)',
    };
  }

  const diff = Math.abs(coingeckoVol - dexscreenerVol);
  const avg = (coingeckoVol + dexscreenerVol) / 2;
  const diffPct = Number(((diff / avg) * 100).toFixed(2));

  const isDiscrepant = diffPct > tolerancePct;
  const message = isDiscrepant
    ? `24h volume divergence: DexScreener ($${(dexscreenerVol / 1e3).toFixed(1)}k) vs CoinGecko ($${(coingeckoVol / 1e3).toFixed(1)}k) differs by ${diffPct}% (threshold: ${tolerancePct}%)`
    : `24h volume verified across DexScreener and CoinGecko within ${diffPct}% tolerance (≤${tolerancePct}%)`;

  return {
    isDiscrepant,
    diffPct,
    message,
  };
}
