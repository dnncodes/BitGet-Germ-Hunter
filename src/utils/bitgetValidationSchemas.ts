import { z } from 'zod';

/**
 * Zod I/O Validation & Sanitization Engine for Bitget Gateway
 * Prevents payload injection, prototype pollution, and malformed responses.
 */

// ============================================================================
// OUTGOING REQUEST SCHEMAS (SANITIZATION & BOUNDARY GUARDS)
// ============================================================================

export const BitgetOrderPayloadSchema = z.object({
  symbol: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3,12}(USDT|USDC|USD)$/, {
      message: 'Symbol must be a valid uppercase pair ending with USDT, USDC, or USD (e.g. VIRTUALUSDT, ATHUSDT).'
    }),
  side: z.enum(['buy', 'sell']),
  orderType: z.enum(['limit', 'market']),
  price: z
    .number()
    .positive({ message: 'Order price must be a positive number.' })
    .max(1000000, { message: 'Price exceeds sanity ceiling.' }),
  size: z
    .number()
    .positive({ message: 'Order size/quantity must be positive.' }),
  totalUsd: z
    .number()
    .positive({ message: 'Total USD value must be greater than zero.' })
    .max(1000, { message: 'Fat-Finger Protection: Single trade USD exceeds $1,000 safety limit.' }),
  clientOid: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{4,40}$/, {
      message: 'Client Order ID must be alphanumeric (4-40 characters).'
    }),
  stopLossPrice: z.number().positive().optional(),
  takeProfitPrice: z.number().positive().optional(),
  takeProfit2Price: z.number().positive().optional(),
  goldenGermId: z.string().optional(),
  triggerReason: z.string().max(200).optional(),
  slippageTolerancePct: z.number().min(0.1).max(10).default(1.5)
});

export type ValidatedBitgetOrderPayload = z.infer<typeof BitgetOrderPayloadSchema>;

export const BitgetCredentialsPayloadSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(8, { message: 'API Key is too short.' })
    .max(128, { message: 'API Key exceeds max length.' })
    .regex(/^[a-zA-Z0-9_-]+$/, { message: 'API Key contains invalid characters.' }),
  secretKey: z
    .string()
    .trim()
    .min(8, { message: 'Secret Key is too short.' })
    .max(256, { message: 'Secret Key exceeds max length.' }),
  passphrase: z
    .string()
    .min(4, { message: 'API Passphrase must be at least 4 characters.' })
    .max(64, { message: 'Passphrase exceeds max length.' }),
  environment: z.enum(['live', 'demo']).default('live')
});

export type ValidatedBitgetCredentialsPayload = z.infer<typeof BitgetCredentialsPayloadSchema>;

export const BitgetBotRuleUpdateSchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(['autonomous', 'semi_auto']),
  minAsymmetricScore: z.number().min(50).max(100),
  allocationType: z.enum(['fixed_usd', 'percent_balance']),
  allocationValue: z.number().positive(),
  maxSingleTradeUsd: z.number().min(10).max(1000, 'Max single order cannot exceed $1,000 limit'),
  dailyLossLimitPct: z.number().min(0.5).max(20.0, 'Daily drawdown limit must be between 0.5% and 20%'),
  slippageTolerancePct: z.number().min(0.1).max(5.0),
  stopLossPct: z.number().min(-50).max(-1),
  takeProfit1Pct: z.number().positive(),
  takeProfit2Pct: z.number().positive(),
  takeProfit3Pct: z.number().positive(),
  requirePassedSecurityAudit: z.boolean(),
  requireWhaleFlowPositive: z.boolean(),
  allowedChains: z.array(z.string())
});

export type ValidatedBitgetBotRules = z.infer<typeof BitgetBotRuleUpdateSchema>;

// ============================================================================
// INCOMING RESPONSE SCHEMAS (DATA INTEGRITY & INJECTION SHIELD)
// ============================================================================

export const BitgetApiResponseSchema = z.object({
  code: z.string().default('00000'),
  msg: z.string().optional().default('success'),
  data: z.any().optional(),
  requestTime: z.union([z.number(), z.string()]).optional()
});

export const BitgetAccountAssetItemSchema = z.object({
  coin: z.string().toUpperCase(),
  available: z.union([z.number(), z.string()]).transform(v => typeof v === 'string' ? parseFloat(v) || 0 : v),
  frozen: z.union([z.number(), z.string()]).transform(v => typeof v === 'string' ? parseFloat(v) || 0 : v),
  usdValue: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  uTime: z.union([z.number(), z.string()]).optional()
});

export const BitgetAccountSummaryResponseSchema = z.object({
  success: z.boolean().default(true),
  isRealAccount: z.boolean().default(false),
  mode: z.string().optional(),
  credentialSource: z.string().optional(),
  maskedKey: z.string().optional(),
  totalEquityUsd: z.number().min(0).default(0),
  availableUsdt: z.number().min(0).default(0),
  balances: z.array(BitgetAccountAssetItemSchema).default([]),
  updatedAt: z.number().optional()
});

export type ValidatedAccountSummary = z.infer<typeof BitgetAccountSummaryResponseSchema>;

export const BitgetSpotTickerItemSchema = z.object({
  symbol: z.string(),
  lastPr: z.union([z.number(), z.string()]).transform(v => typeof v === 'string' ? parseFloat(v) || 0 : v),
  bidPr: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  askPr: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  high24h: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  low24h: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  baseVolume: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  quoteVolume: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  change24h: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0)),
  change24hPct: z.union([z.number(), z.string()]).optional().transform(v => typeof v === 'string' ? parseFloat(v) || 0 : (v || 0))
});

export const BitgetDiagnosticStageSchema = z.object({
  stage: z.string(),
  passed: z.boolean(),
  latencyMs: z.number(),
  details: z.string()
});

export const BitgetDiagnosticResponseSchema = z.object({
  success: z.boolean(),
  isRealAccount: z.boolean().default(false),
  overallStatus: z.string(),
  error: z.string().nullable().optional(),
  remediation: z.string().optional(),
  stages: z.array(BitgetDiagnosticStageSchema).default([]),
  diagnosticSummary: z.object({
    readPermission: z.boolean().default(false),
    tradePermission: z.boolean().default(false),
    zeroWithdrawalGuaranteed: z.boolean().default(true),
    clockDriftMs: z.number().optional(),
    totalLatencyMs: z.number().optional(),
    remediation: z.string().optional()
  }).optional()
});

export type ValidatedDiagnosticResponse = z.infer<typeof BitgetDiagnosticResponseSchema>;

// ============================================================================
// SANITIZATION & VALIDATION HELPER FUNCTIONS
// ============================================================================

/**
 * Sanitizes and validates an outgoing order payload against strict risk constraints
 */
export function sanitizeAndValidateOrderPayload(raw: any): {
  isValid: boolean;
  sanitized: ValidatedBitgetOrderPayload | null;
  error: string | null;
} {
  try {
    const sanitizedRaw = {
      ...raw,
      symbol: String(raw.symbol || '').trim().toUpperCase(),
      clientOid: String(raw.clientOid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36),
      price: Number(raw.price),
      size: Number(raw.size),
      totalUsd: Number(raw.totalUsd || (raw.price * raw.size)),
      slippageTolerancePct: Number(raw.slippageTolerancePct || 1.5)
    };

    const parsed = BitgetOrderPayloadSchema.parse(sanitizedRaw);
    return {
      isValid: true,
      sanitized: parsed,
      error: null
    };
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      const issues = err.issues || [];
      const messages = issues.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
      return { isValid: false, sanitized: null, error: `Validation Error: ${messages || err.message}` };
    }
    return { isValid: false, sanitized: null, error: err.message || 'Payload validation failed.' };
  }
}

/**
 * Sanitizes and validates incoming account summary responses
 */
export function sanitizeAndValidateAccountSummary(data: any): ValidatedAccountSummary {
  try {
    return BitgetAccountSummaryResponseSchema.parse(data);
  } catch (err) {
    console.warn('Account summary response failed strict schema validation, falling back safely:', err);
    return {
      success: Boolean(data?.success),
      isRealAccount: Boolean(data?.isRealAccount),
      totalEquityUsd: Number(data?.totalEquityUsd || 0),
      availableUsdt: Number(data?.availableUsdt || 0),
      balances: Array.isArray(data?.balances) ? data.balances : []
    };
  }
}

/**
 * Sanitizes and validates incoming diagnostic responses
 */
export function sanitizeAndValidateDiagnosticResponse(data: any): ValidatedDiagnosticResponse {
  try {
    return BitgetDiagnosticResponseSchema.parse(data);
  } catch (err) {
    console.warn('Diagnostic response failed strict schema validation, falling back safely:', err);
    return {
      success: Boolean(data?.success),
      isRealAccount: Boolean(data?.isRealAccount),
      overallStatus: String(data?.overallStatus || 'UNKNOWN'),
      error: data?.error || 'Validation parse warning',
      remediation: data?.remediation || '',
      stages: Array.isArray(data?.stages) ? data.stages : []
    };
  }
}
