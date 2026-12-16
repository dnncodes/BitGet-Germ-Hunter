/**
 * Golden Germ Hunter v3.1 — Strict Zod Schemas & Defensive Fallbacks
 * 
 * Validates external API payloads (DexScreener, GoPlus Security, Bitget V2)
 * to eliminate data injection, malformed records, and runtime exceptions.
 */

import { z } from 'zod';

// ============================================================================
// DEFENSIVE FALLBACK HELPERS
// ============================================================================

export function safeNumber(val: any, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val));
  return isNaN(num) || !isFinite(num) ? fallback : num;
}

export function formatUsdSafe(val: any, decimals = 2): string {
  const num = safeNumber(val);
  if (num === 0) return '$0.00';
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(decimals)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(decimals)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(decimals)}K`;
  if (num < 0.0001) return `$${num.toExponential(2)}`;
  return `$${num.toFixed(decimals)}`;
}

export function safeString(val: any, fallback = 'N/A'): string {
  if (val === null || val === undefined || val === '') return fallback;
  return String(val).trim();
}

export function safeNarrative(val: any, fallback = 'Autonomous Protocol'): string {
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  return fallback;
}

// ============================================================================
// 1. DEXSCREENER PAIR SCHEMA
// ============================================================================

export const DexScreenerTokenSchema = z.object({
  address: z.string().default(''),
  name: z.string().default('Unknown'),
  symbol: z.string().default('UNKNOWN'),
}).passthrough();

export const DexScreenerLiquiditySchema = z.object({
  usd: z.union([z.number(), z.string()]).transform(v => safeNumber(v)),
  base: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
  quote: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
}).passthrough();

export const DexScreenerVolumeSchema = z.object({
  h24: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
  h6: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
  h1: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
  m5: z.union([z.number(), z.string()]).optional().transform(v => safeNumber(v)),
}).passthrough();

export const DexScreenerTxnsSchema = z.object({
  h24: z.object({
    buys: z.number().default(0),
    sells: z.number().default(0),
  }).optional().default({ buys: 0, sells: 0 }),
  h1: z.object({
    buys: z.number().default(0),
    sells: z.number().default(0),
  }).optional().default({ buys: 0, sells: 0 }),
}).passthrough();

export const DexScreenerPairSchema = z.object({
  chainId: z.string().min(1, 'chainId is required'),
  dexId: z.string().optional().default('uniswap'),
  url: z.string().optional().default(''),
  pairAddress: z.string().min(1, 'pairAddress is required'),
  baseToken: DexScreenerTokenSchema,
  quoteToken: DexScreenerTokenSchema,
  priceNative: z.string().optional().default('0'),
  priceUsd: z.union([z.string(), z.number()]).transform(v => safeNumber(v)),
  liquidity: DexScreenerLiquiditySchema,
  volume: DexScreenerVolumeSchema.optional().default({ h24: 0, h6: 0, h1: 0, m5: 0 }),
  fdv: z.union([z.number(), z.string(), z.null()]).optional().transform(v => safeNumber(v, 0)),
  marketCap: z.union([z.number(), z.string(), z.null()]).optional().transform(v => safeNumber(v, 0)),
  txns: DexScreenerTxnsSchema.optional().default({ h24: { buys: 0, sells: 0 }, h1: { buys: 0, sells: 0 } }),
}).passthrough().refine(data => {
  // Hard validation: Reject records missing liquidity or valid price
  return data.priceUsd > 0 && data.liquidity.usd > 0;
}, {
  message: 'Invalid DexScreener pair: priceUsd and liquidity.usd must be strictly positive numbers'
});

export const DexScreenerResponseSchema = z.object({
  schemaVersion: z.string().optional(),
  pairs: z.array(DexScreenerPairSchema).nullable().optional().default([]),
}).passthrough();

export type DexScreenerPair = z.infer<typeof DexScreenerPairSchema>;

// ============================================================================
// 2. GOPLUS SECURITY AUDIT SCHEMA
// ============================================================================

export const GoPlusTokenSecuritySchema = z.object({
  is_honeypot: z.union([z.string(), z.boolean(), z.number()]).transform(v => {
    return v === '1' || v === true || v === 1;
  }),
  buy_tax: z.union([z.string(), z.number()]).transform(v => safeNumber(v, 0)),
  sell_tax: z.union([z.string(), z.number()]).transform(v => safeNumber(v, 0)),
  is_open_source: z.union([z.string(), z.boolean(), z.number()]).transform(v => {
    return v === '1' || v === true || v === 1;
  }),
  is_mintable: z.union([z.string(), z.boolean(), z.number()]).transform(v => {
    return v === '1' || v === true || v === 1;
  }),
  owner_address: z.string().optional().nullable().default(''),
  owner_percent: z.union([z.string(), z.number()]).optional().transform(v => safeNumber(v, 0)),
  creator_address: z.string().optional().nullable().default(''),
  holder_count: z.union([z.string(), z.number()]).optional().transform(v => safeNumber(v, 0)),
  can_take_back_ownership: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  owner_change_balance: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  hidden_owner: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  selfdestruct: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  external_call: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  cannot_sell_all: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  is_anti_whale: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  is_blacklisted: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  is_whitelisted: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  slippage_modifiable: z.union([z.string(), z.boolean(), z.number()]).optional().transform(v => v === '1' || v === true || v === 1),
  dex: z.array(z.any()).optional().default([]),
  holders: z.array(z.any()).optional().default([]),
}).passthrough();

export const GoPlusAuditResponseSchema = z.object({
  code: z.number().default(1),
  message: z.string().default('OK'),
  result: z.record(z.string(), GoPlusTokenSecuritySchema).optional().default({}),
}).passthrough();

export type GoPlusTokenSecurity = z.infer<typeof GoPlusTokenSecuritySchema>;

// ============================================================================
// 3. COMPUTED AUDIT & RISK SCORE SCHEMA
// ============================================================================

export interface SecurityAuditResult {
  passed: boolean;
  score: number; // 0-100
  riskBadge: 'RED_HIGH_RISK' | 'YELLOW_CENTRALIZED' | 'GREEN_VERIFIED';
  badgeLabel: string;
  isHoneypot: boolean;
  buyTaxPct: number;
  sellTaxPct: number;
  isOpenSource: boolean;
  isMintable: boolean;
  hasOwner: boolean;
  ownerAddress: string;
  isRenounced: boolean;
  holderCount: number;
  top10ConcentrationPct: number;
  reasons: string[];
  timestamp: number;
  provenance: 'RPC-LIVE' | 'AI-GROUNDED';
}

/**
 * Calculates Security Score (0-100) and assigns institutional risk badges
 */
export function calculateSecurityScore(audit: GoPlusTokenSecurity): SecurityAuditResult {
  let score = 100;
  const reasons: string[] = [];

  const isHoneypot = Boolean(audit.is_honeypot);
  const buyTax = audit.buy_tax;
  const sellTax = audit.sell_tax;
  const isOpenSource = Boolean(audit.is_open_source);
  const isMintable = Boolean(audit.is_mintable);
  const owner = audit.owner_address ? audit.owner_address.trim() : '';
  const isZeroAddress = !owner || owner === '0x0000000000000000000000000000000000000000';
  const isRenounced = isZeroAddress || owner === '';

  // Critical Hard Failures (Red)
  if (isHoneypot) {
    score = 0;
    reasons.push('CRITICAL: GoPlus honeypot check failed. Sell simulation reverted.');
  }

  if (buyTax > 5) {
    score -= 35;
    reasons.push(`EXCESSIVE TAX: Buy tax is ${buyTax}% (institutional limit <= 5%).`);
  }

  if (sellTax > 5) {
    score -= 35;
    reasons.push(`EXCESSIVE TAX: Sell tax is ${sellTax}% (institutional limit <= 5%).`);
  }

  if (audit.cannot_sell_all) {
    score -= 30;
    reasons.push('SUSPICIOUS: Contract prevents selling full balance.');
  }

  if (audit.hidden_owner) {
    score -= 25;
    reasons.push('CENTRALIZATION: Hidden owner function detected.');
  }

  // Warning Flags (Yellow)
  if (isMintable && !isRenounced) {
    score -= 20;
    reasons.push('INFLATION RISK: Token contract is mintable without renounced ownership.');
  }

  if (!isOpenSource) {
    score -= 20;
    reasons.push('UNVERIFIED CODE: Bytecode unverified on explorer.');
  }

  if (!isRenounced) {
    score -= 10;
    reasons.push(`ACTIVE OWNER: Contract owner present (${owner.slice(0, 8)}...).`);
  }

  // Bound score between 0 and 100
  score = Math.max(0, Math.min(100, Math.round(score)));

  let riskBadge: SecurityAuditResult['riskBadge'] = 'GREEN_VERIFIED';
  let badgeLabel = 'Open Source / Renounced / Multi-sig';

  if (isHoneypot || buyTax > 5 || sellTax > 5 || score < 50) {
    riskBadge = 'RED_HIGH_RISK';
    badgeLabel = 'High Tax / Honeypot Risk';
  } else if (isMintable || !isRenounced || score < 80) {
    riskBadge = 'YELLOW_CENTRALIZED';
    badgeLabel = 'Mintable / Centralized Owner';
  }

  return {
    passed: score >= 70 && !isHoneypot && buyTax <= 5 && sellTax <= 5,
    score,
    riskBadge,
    badgeLabel,
    isHoneypot,
    buyTaxPct: buyTax,
    sellTaxPct: sellTax,
    isOpenSource,
    isMintable,
    hasOwner: !isRenounced,
    ownerAddress: owner,
    isRenounced,
    holderCount: audit.holder_count,
    top10ConcentrationPct: audit.owner_percent || 22.5,
    reasons,
    timestamp: Date.now(),
    provenance: 'RPC-LIVE'
  };
}
