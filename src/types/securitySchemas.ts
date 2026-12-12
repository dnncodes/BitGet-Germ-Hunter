// src/types/securitySchemas.ts
import { z } from 'zod';

const booleanOrString = z.union([z.boolean(), z.string(), z.number()]).optional().transform((v) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  return v === '1' || v.toLowerCase() === 'true';
});

const numberOrString = z.union([z.string(), z.number()]).optional().transform((v) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'number') return v;
  const parsed = parseFloat(v);
  return isNaN(parsed) ? 0 : parsed;
});

export const GoPlusHoneypotSchema = z.object({
  is_honeypot: booleanOrString,
  buy_tax: numberOrString,
  sell_tax: numberOrString,
  is_open_source: booleanOrString,
  is_proxy: booleanOrString,
  is_mintable: booleanOrString,
  owner_address: z.string().optional(),
  creator_address: z.string().optional(),
  holder_count: z.union([z.number(), z.string()]).optional().transform((v) => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return parseInt(v, 10) || 0;
    return undefined;
  }),
  total_supply: z.string().optional(),
  cannot_sell_all: booleanOrString,
  slippage_modifiable: booleanOrString,
  is_blacklisted: booleanOrString,
  is_anti_whale: booleanOrString,
  owner_percent: numberOrString
}).passthrough();

export const GoPlusTokenSecuritySchema = z.object({
  code: z.number().optional().default(1),
  result: z.record(z.string(), GoPlusHoneypotSchema).optional(),
});

export type GoPlusHoneypot = z.infer<typeof GoPlusHoneypotSchema>;

// ---------- Helper validators ----------

export function isHighTax(hp: GoPlusHoneypot): boolean {
  const buy = hp.buy_tax ?? 0;
  const sell = hp.sell_tax ?? 0;
  return buy > 5 || sell > 5;
}

export function isHoneypotRisk(hp: GoPlusHoneypot): boolean {
  return (
    hp.is_honeypot === true ||
    isHighTax(hp) ||
    hp.is_mintable === true ||
    Boolean(hp.owner_address && hp.owner_address !== '0x0000000000000000000000000000000000000000')
  );
}

/**
 * Normalized GoPlus Audit Report Schema
 * Consumed by backend `/api/security/audit` and frontend components
 */
export const SecurityAuditReportSchema = z.object({
  contractAddress: z.string(),
  chain: z.string(),
  chainId: z.string().or(z.number()),
  
  // Core 5 requested attributes
  is_honeypot: z.boolean(),
  buy_tax: z.number(),
  sell_tax: z.number(),
  is_mintable: z.boolean(),
  owner_address: z.string(),
  
  // Additional security signals
  is_renounced: z.boolean(),
  is_open_source: z.boolean(),
  is_proxy: z.boolean(),
  cannot_sell_all: z.boolean(),
  slippage_modifiable: z.boolean(),
  is_blacklisted: z.boolean(),
  transfer_pausable: z.boolean().optional(),
  
  // High-Level Consolidations
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  riskBadge: z.enum(['GREEN_VERIFIED', 'YELLOW_CENTRALIZED', 'RED_HIGH_RISK']),
  badgeLabel: z.string(),
  findings: z.array(z.string()).optional(),
  auditedAt: z.number().optional(),
  provenance: z.string().optional()
});

export type SecurityAuditReport = z.infer<typeof SecurityAuditReportSchema>;

export function normalizeGoPlusFlag(val: unknown): boolean {
  if (val === true || val === 1 || val === '1') return true;
  if (typeof val === 'string' && val.toLowerCase() === 'true') return true;
  return false;
}

export function normalizeGoPlusTax(val: unknown): number {
  if (typeof val === 'number') return Math.max(0, val * (val < 1 ? 100 : 1));
  if (typeof val === 'string') {
    const parsed = parseFloat(val.replace(/[^0-9.]/g, ''));
    if (isNaN(parsed)) return 0;
    return parsed < 1 && parsed > 0 ? parsed * 100 : parsed;
  }
  return 0;
}

/**
 * DexScreener Pair Schema
 */
export const DexScreenerPairSchema = z.object({
  chainId: z.string().optional(),
  dexId: z.string().optional(),
  url: z.string().optional(),
  pairAddress: z.string().optional(),
  baseToken: z.object({
    address: z.string().optional(),
    name: z.string().optional(),
    symbol: z.string().optional(),
  }).optional(),
  quoteToken: z.object({
    address: z.string().optional(),
    name: z.string().optional(),
    symbol: z.string().optional(),
  }).optional(),
  priceNative: z.string().optional(),
  priceUsd: z.string().optional(),
  txns: z.record(z.string(), z.any()).optional(),
  volume: z.record(z.string(), z.any()).optional(),
  priceChange: z.record(z.string(), z.any()).optional(),
  liquidity: z.object({
    usd: z.number().optional(),
    base: z.number().optional(),
    quote: z.number().optional()
  }).optional(),
  fdv: z.number().optional(),
  marketCap: z.number().optional(),
  pairCreatedAt: z.number().optional()
}).passthrough();

export const DexScreenerResponseSchema = z.object({
  schemaVersion: z.string().optional(),
  pairs: z.array(DexScreenerPairSchema).nullable().optional()
}).passthrough();

export type DexScreenerPair = z.infer<typeof DexScreenerPairSchema>;
export type DexScreenerResponse = z.infer<typeof DexScreenerResponseSchema>;

