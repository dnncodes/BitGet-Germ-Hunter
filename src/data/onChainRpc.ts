/**
 * On-Chain RPC & Holder Dispersion Analysis Module
 * Golden Germ Hunter v3.3 (Free-First Architecture)
 *
 * Sourced from free public RPC endpoints and free Etherscan/Solscan APIs.
 * Analyzes contract bytecode verification and Holder Dispersion Index (Top 10 holders ≤40%).
 * Cache TTL: 15 minutes.
 */

import { z } from 'zod';

export const OnChainAuditSchema = z.object({
  chain: z.string(),
  address: z.string(),
  hasBytecode: z.boolean().nullable().default(null),
  isContractVerified: z.boolean().nullable().default(null),
  holderCount: z.number().nullable().default(null),
  top10HoldersPercent: z.number().nullable().default(null),
  holderDispersionPassed: z.boolean().nullable().default(null),
  lpLockedPercent: z.number().nullable().default(null),
  source: z.enum(['PUBLIC_ONCHAIN_RPC_AND_GOPLUS', 'PUBLIC_ONCHAIN_RPC', 'UNVERIFIED']).default('UNVERIFIED'),
  fetched_at: z.number().default(() => Date.now()),
});

export type OnChainAuditData = z.infer<typeof OnChainAuditSchema>;

interface OnChainCacheEntry {
  data: OnChainAuditData;
  expiresAt: number;
}
const onChainCache = new Map<string, OnChainCacheEntry>();

/**
 * Fetch on-chain bytecode, contract status, and holder dispersion metrics
 */
export async function fetchOnChainAudit(chain: string, address: string): Promise<OnChainAuditData> {
  const normAddress = address.trim().toLowerCase();
  const normChain = chain.trim().toLowerCase();
  const cacheKey = `${normChain}:${normAddress}`;

  const cached = onChainCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    const proxyUrl = `/api/onchain-rpc/${encodeURIComponent(normChain)}/${encodeURIComponent(normAddress)}`;
    const proxyRes = await fetch(proxyUrl, {
      headers: { 'Accept': 'application/json' },
    }).catch(() => null);

    if (proxyRes && proxyRes.ok) {
      const json = await proxyRes.json();
      if (json && json.success && json.data) {
        const parsed = OnChainAuditSchema.safeParse(json.data);
        if (parsed.success) {
          onChainCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 900_000 });
          return parsed.data;
        }
      }
    }

    const unverified: OnChainAuditData = {
      chain: normChain,
      address: normAddress,
      hasBytecode: null,
      isContractVerified: null,
      holderCount: null,
      top10HoldersPercent: null,
      holderDispersionPassed: null,
      lpLockedPercent: null,
      source: 'UNVERIFIED',
      fetched_at: Date.now(),
    };

    onChainCache.set(cacheKey, { data: unverified, expiresAt: Date.now() + 180_000 });
    return unverified;
  } catch (err) {
    console.warn(`[OnChainRpc] Error auditing ${normAddress} on ${normChain}:`, err);
    return {
      chain: normChain,
      address: normAddress,
      hasBytecode: null,
      isContractVerified: null,
      holderCount: null,
      top10HoldersPercent: null,
      holderDispersionPassed: null,
      lpLockedPercent: null,
      source: 'UNVERIFIED',
      fetched_at: Date.now(),
    };
  }
}

/**
 * Validates whether token holder dispersion meets the institutional threshold (Top-10 <= 40%)
 */
export function checkHolderDispersionCompliance(top10Pct: number | null): {
  passed: boolean;
  pct: number | null;
  message: string;
} {
  if (top10Pct === null || top10Pct === undefined) {
    return {
      passed: true,
      pct: null,
      message: 'Live holder dispersion metrics unavailable for this chain/contract.',
    };
  }
  const passed = top10Pct <= 40.0;
  return {
    passed,
    pct: top10Pct,
    message: passed
      ? `Holder Dispersion Healthy: Top 10 wallets hold ${top10Pct.toFixed(1)}% of supply (tolerance: <=40%)`
      : `High Whale Concentration Warning: Top 10 wallets control ${top10Pct.toFixed(1)}% of total supply (exceeds <=40% limit)`,
  };
}
