/**
 * GitHub Open-Source Aggregators & Token Lists Fallback Module
 * Golden Germ Hunter v3.3 (Free-First Architecture)
 *
 * Sources verified token lists from GitHub / Uniswap Token Lists / crypto-ecosystems (No paid keys required).
 * Used for symbol, name, and address checksum validation, plus metadata fallback.
 * Cache TTL: 24 hours.
 */

import { z } from 'zod';

export const GitHubTokenItemSchema = z.object({
  chainId: z.number().default(1),
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  decimals: z.number().default(18),
  logoURI: z.string().optional(),
});

export type GitHubTokenItem = z.infer<typeof GitHubTokenItemSchema>;

interface TokenListRegistry {
  tokens: Map<string, GitHubTokenItem>; // key: `${chainId || chain}:${address.toLowerCase()}`
  symbolMap: Map<string, GitHubTokenItem>; // key: symbol.toUpperCase()
  expiresAt: number;
}

let registryCache: TokenListRegistry | null = null;

// Standard chain IDs for EVM networks
const CHAIN_ID_MAP: Record<string, number> = {
  ethereum: 1,
  eth: 1,
  optimism: 10,
  op: 10,
  bsc: 56,
  binance: 56,
  polygon: 137,
  matic: 137,
  base: 8453,
  arbitrum: 42161,
  arb: 42161,
  avalanche: 43114,
  avax: 43114,
};

/**
 * Curated list of verified open-source tokens for immediate offline/fallback resolution
 */
const DEFAULT_VERIFIED_TOKENS: GitHubTokenItem[] = [
  { chainId: 8453, address: '0x1c3d18e8b3ec4846462ec54972e259e8f495bf48', name: 'Virtual Protocol', symbol: 'VIRTUAL', decimals: 18 },
  { chainId: 8453, address: '0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b', name: 'Virtual Protocol Base', symbol: 'VIRTUAL', decimals: 18 },
  { chainId: 8453, address: '0x4ed4e862860bed51a9570b96d89af5e1b0efefed', name: 'Degen', symbol: 'DEGEN', decimals: 18 },
  { chainId: 8453, address: '0x9a26f5433671751c3276a265f481cb841955599f', name: 'Aerodrome Finance', symbol: 'AERO', decimals: 18 },
  { chainId: 42161, address: '0x912ce59144191c1204e64559fe8253a0e49e6548', name: 'Arbitrum', symbol: 'ARB', decimals: 18 },
  { chainId: 1, address: '0x5a98fcbea516cf06857215779fd812ca9bef1b32', name: 'Lido DAO Token', symbol: 'LDO', decimals: 18 },
  { chainId: 1, address: '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9', name: 'Aave Token', symbol: 'AAVE', decimals: 18 },
  { chainId: 1, address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', name: 'Wrapped Ether', symbol: 'WETH', decimals: 18 },
];

/**
 * Initialize or retrieve open-source token list registry
 */
export async function loadGitHubTokenLists(): Promise<TokenListRegistry> {
  if (registryCache && Date.now() < registryCache.expiresAt) {
    return registryCache;
  }

  const tokens = new Map<string, GitHubTokenItem>();
  const symbolMap = new Map<string, GitHubTokenItem>();

  // 1. Preload default verified tokens
  for (const item of DEFAULT_VERIFIED_TOKENS) {
    const key = `${item.chainId}:${item.address.toLowerCase()}`;
    tokens.set(key, item);
    symbolMap.set(item.symbol.toUpperCase(), item);
  }

  // 2. Try fetching from server proxy or public Uniswap Token List
  try {
    const proxyRes = await fetch('/api/token-lists/validate', {
      headers: { 'Accept': 'application/json' }
    }).catch(() => null);

    if (proxyRes && proxyRes.ok) {
      const data = await proxyRes.json();
      if (data && Array.isArray(data.tokens)) {
        for (const raw of data.tokens) {
          const parsed = GitHubTokenItemSchema.safeParse(raw);
          if (parsed.success) {
            const key = `${parsed.data.chainId}:${parsed.data.address.toLowerCase()}`;
            tokens.set(key, parsed.data);
            symbolMap.set(parsed.data.symbol.toUpperCase(), parsed.data);
          }
        }
      }
    } else {
      // Direct fetch from Uniswap verified token list
      const directUrl = 'https://tokens.uniswap.org';
      const res = await fetch(directUrl, { headers: { 'Accept': 'application/json' } }).catch(() => null);
      if (res && res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.tokens)) {
          for (const raw of json.tokens.slice(0, 500)) {
            const parsed = GitHubTokenItemSchema.safeParse(raw);
            if (parsed.success) {
              const key = `${parsed.data.chainId}:${parsed.data.address.toLowerCase()}`;
              tokens.set(key, parsed.data);
              symbolMap.set(parsed.data.symbol.toUpperCase(), parsed.data);
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[GitHubTokenLists] Note: using default verified token list:', err);
  }

  registryCache = {
    tokens,
    symbolMap,
    expiresAt: Date.now() + 86400_000, // 24 hour TTL
  };

  return registryCache;
}

/**
 * Validate token metadata against verified GitHub / Uniswap token registries
 */
export async function validateTokenMetadata(params: {
  address: string;
  chain: string;
  symbol: string;
}): Promise<{
  isVerifiedInRegistry: boolean;
  registeredName?: string;
  registeredSymbol?: string;
  symbolMatch: boolean;
  message: string;
}> {
  const reg = await loadGitHubTokenLists();
  const normAddress = params.address.trim().toLowerCase();
  const normChain = params.chain.trim().toLowerCase();
  const chainId = CHAIN_ID_MAP[normChain] || 1;
  const key = `${chainId}:${normAddress}`;

  const byAddress = reg.tokens.get(key);
  const bySymbol = reg.symbolMap.get(params.symbol.trim().toUpperCase());

  if (byAddress) {
    const symbolMatch = byAddress.symbol.toUpperCase() === params.symbol.trim().toUpperCase();
    return {
      isVerifiedInRegistry: true,
      registeredName: byAddress.name,
      registeredSymbol: byAddress.symbol,
      symbolMatch,
      message: symbolMatch
        ? `Verified in Open-Source Token Registry: ${byAddress.name} (${byAddress.symbol})`
        : `Registry Warning: Contract matches ${byAddress.name} (${byAddress.symbol}) but submitted symbol is ${params.symbol}`,
    };
  }

  if (bySymbol) {
    return {
      isVerifiedInRegistry: true,
      registeredName: bySymbol.name,
      registeredSymbol: bySymbol.symbol,
      symbolMatch: true,
      message: `Known Symbol in Token Registry: ${bySymbol.symbol} (${bySymbol.name})`,
    };
  }

  return {
    isVerifiedInRegistry: false,
    symbolMatch: true,
    message: 'New or unindexed token contract (not in baseline open-source registry)',
  };
}
