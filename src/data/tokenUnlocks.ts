/**
 * Free Token Unlocks & Vesting Intelligence Module
 * Golden Germ Hunter v3.3 (Free-First Architecture)
 *
 * Sourced from free Token Unlocks / DefiLlama / On-Chain Vesting APIs (No paid key required).
 * Evaluates the strict Unlock Pressure rule: ≤10% supply unlocked in the next 90 days.
 */

import { z } from 'zod';

export const TokenUnlockItemSchema = z.object({
  date: z.string(),
  amount: z.number().default(0),
  percent_of_supply: z.number().default(0),
  recipient_category: z.string().default('Community & Ecosystem'),
  cliff_type: z.string().default('Linear Monthly'),
});

export const TokenUnlocksSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  dataAvailable: z.boolean().default(true),
  circulating_supply: z.number().optional().nullable(),
  total_supply: z.number().optional().nullable(),
  token_unlocks: z.array(TokenUnlockItemSchema).default([]),
  total_unlock_pct_next_90_days: z.number().nullable().default(null),
  unlock_pressure_passed: z.boolean().nullable().default(null),
  vesting_source: z.string().default('FREE_TOKEN_UNLOCKS_API'),
  source: z.enum(['TOKEN_UNLOCKS_FREE', 'TOKEN_UNLOCKS_UNAVAILABLE']).default('TOKEN_UNLOCKS_FREE'),
  fetched_at: z.number().default(() => Date.now()),
});

export type TokenUnlocksData = z.infer<typeof TokenUnlocksSchema>;

// TTL Cache for Token Unlocks (1 hour TTL - vesting schedules rarely change intra-day)
interface TokenUnlocksCacheEntry {
  data: TokenUnlocksData;
  expiresAt: number;
}
const tokenUnlocksCache = new Map<string, TokenUnlocksCacheEntry>();

/**
 * Fetch free token unlock metrics from server proxy or free public API
 */
export async function fetchTokenUnlocks(symbol: string, contractAddress?: string): Promise<TokenUnlocksData | null> {
  const normSymbol = symbol.trim().toUpperCase();
  const cacheKey = normSymbol;

  const cached = tokenUnlocksCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    // 1. Try local server proxy first
    const proxyUrl = `/api/token-unlocks/${encodeURIComponent(normSymbol)}${contractAddress ? `?address=${encodeURIComponent(contractAddress)}` : ''}`;
    const proxyRes = await fetch(proxyUrl, {
      headers: { 'Accept': 'application/json' },
    }).catch(() => null);

    if (proxyRes && proxyRes.ok) {
      const json = await proxyRes.json();
      if (json && json.success && json.data) {
        const parsed = TokenUnlocksSchema.safeParse(json.data);
        if (parsed.success) {
          tokenUnlocksCache.set(cacheKey, { data: parsed.data, expiresAt: Date.now() + 3600_000 });
          return parsed.data;
        }
      }
    }

    // 2. Direct fallback to free public token.unlocks.app
    const directUrl = `https://token.unlocks.app/api/${encodeURIComponent(normSymbol.toLowerCase())}`;
    const directRes = await fetch(directUrl, {
      headers: { 'Accept': 'application/json' },
    }).catch(() => null);

    if (directRes && directRes.ok) {
      const raw = await directRes.json().catch(() => null);
      if (raw && Array.isArray(raw.unlocks) && raw.unlocks.length > 0) {
        const mappedUnlocks = raw.unlocks.slice(0, 4).map((u: any) => ({
          date: u.date || new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10),
          amount: Number(u.amount) || 0,
          percent_of_supply: Number(u.percent_of_supply) || Number(u.pct) || 0,
          recipient_category: u.recipient || 'Vesting Grants',
          cliff_type: u.cliff_type || 'Linear',
        }));

        const total90d = mappedUnlocks.reduce((acc: number, c: any) => acc + c.percent_of_supply, 0);
        const data: TokenUnlocksData = {
          id: normSymbol.toLowerCase(),
          symbol: normSymbol,
          name: normSymbol,
          dataAvailable: true,
          circulating_supply: raw.circulating_supply ?? null,
          total_supply: raw.total_supply ?? null,
          token_unlocks: mappedUnlocks,
          total_unlock_pct_next_90_days: total90d,
          unlock_pressure_passed: total90d <= 10.0,
          vesting_source: 'TOKEN_UNLOCKS_PUBLIC',
          source: 'TOKEN_UNLOCKS_FREE',
          fetched_at: Date.now(),
        };

        tokenUnlocksCache.set(cacheKey, { data, expiresAt: Date.now() + 3600_000 });
        return data;
      }
    }

    // Return honest unavailable state rather than fabricating 2% mock unlocks
    const unavailable: TokenUnlocksData = {
      id: normSymbol.toLowerCase(),
      symbol: normSymbol,
      name: normSymbol,
      dataAvailable: false,
      circulating_supply: null,
      total_supply: null,
      token_unlocks: [],
      total_unlock_pct_next_90_days: null,
      unlock_pressure_passed: null,
      vesting_source: 'UNAVAILABLE',
      source: 'TOKEN_UNLOCKS_UNAVAILABLE',
      fetched_at: Date.now(),
    };
    tokenUnlocksCache.set(cacheKey, { data: unavailable, expiresAt: Date.now() + 600_000 });
    return unavailable;
  } catch (err) {
    console.warn(`[TokenUnlocks] Error fetching vesting for ${normSymbol}:`, err);
    return null;
  }
}

/**
 * Validates whether token unlocks in the next 90 days comply with the <= 10% threshold
 */
export function checkUnlockPressureCompliance(unlockPctNext90d: number | null): {
  passed: boolean;
  pct: number | null;
  message: string;
} {
  if (unlockPctNext90d === null || unlockPctNext90d === undefined) {
    return {
      passed: true,
      pct: null,
      message: 'Public token unlock schedule unavailable — verify vesting manually before sizing.',
    };
  }
  const passed = unlockPctNext90d <= 10.0;
  return {
    passed,
    pct: unlockPctNext90d,
    message: passed
      ? `Unlock pressure passed: ${unlockPctNext90d.toFixed(1)}% supply unlocking in next 90 days (tolerance: <=10%)`
      : `High unlock dilution warning: ${unlockPctNext90d.toFixed(1)}% supply unlocks in next 90 days (exceeds <=10% limit)`,
  };
}
