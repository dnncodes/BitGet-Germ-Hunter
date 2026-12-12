import { z } from 'zod';
import {
  BitgetOrderPayloadSchema,
  BitgetCredentialsPayloadSchema,
  BitgetBotRuleUpdateSchema,
  ValidatedBitgetOrderPayload,
  ValidatedBitgetCredentialsPayload,
  ValidatedBitgetBotRules
} from './bitgetValidationSchemas';

/**
 * Enterprise Payload Interceptor & Sanitizer
 * Intercepts every outgoing payload in BitgetAutomationTerminal and associated services,
 * sanitizes strings against injection / XSS vectors, validates numerical bounds,
 * and rejects malformed requests before network execution.
 */

export interface InterceptionResult<T> {
  success: boolean;
  sanitizedPayload: T | null;
  error: string | null;
  warnings: string[];
}

/**
 * Sanitizes input strings by trimming whitespace and stripping unsafe script/injection control characters.
 */
function sanitizeString(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[<>'"`;\\]/g, '') // Strip typical injection / script characters
    .trim();
}

/**
 * Validates and sanitizes order execution payloads before transmission to backend / Bitget V2 API.
 */
export function interceptAndSanitizeOrderPayload(rawPayload: Record<string, any>): InterceptionResult<ValidatedBitgetOrderPayload> {
  const warnings: string[] = [];

  try {
    if (!rawPayload || typeof rawPayload !== 'object') {
      return {
        success: false,
        sanitizedPayload: null,
        error: 'Payload is null or malformed.',
        warnings: []
      };
    }

    const symbolSanitized = sanitizeString(rawPayload.symbol).toUpperCase();
    const side = rawPayload.side === 'sell' ? 'sell' : 'buy';
    const orderType = rawPayload.orderType === 'limit' ? 'limit' : 'market';
    const priceNum = parseFloat(rawPayload.price) || 0;
    const sizeNum = parseFloat(rawPayload.size) || 0;
    let totalUsdNum = parseFloat(rawPayload.totalUsd);
    
    if (isNaN(totalUsdNum) || totalUsdNum <= 0) {
      totalUsdNum = priceNum * sizeNum;
    }

    // Auto-generate or sanitize client order ID
    let rawOid = rawPayload.clientOid ? sanitizeString(rawPayload.clientOid) : '';
    if (!rawOid || rawOid.length < 4) {
      rawOid = `gg_${symbolSanitized.toLowerCase().slice(0, 8)}_${Date.now()}`;
      warnings.push('Client Order ID was missing or invalid; securely auto-generated.');
    }

    const preprocessed = {
      symbol: symbolSanitized,
      side,
      orderType,
      price: priceNum,
      size: sizeNum,
      totalUsd: totalUsdNum,
      clientOid: rawOid.slice(0, 36),
      stopLossPrice: rawPayload.stopLossPrice ? parseFloat(rawPayload.stopLossPrice) : undefined,
      takeProfitPrice: rawPayload.takeProfitPrice ? parseFloat(rawPayload.takeProfitPrice) : undefined,
      takeProfit2Price: rawPayload.takeProfit2Price ? parseFloat(rawPayload.takeProfit2Price) : undefined,
      goldenGermId: rawPayload.goldenGermId ? sanitizeString(rawPayload.goldenGermId) : undefined,
      triggerReason: rawPayload.triggerReason ? sanitizeString(rawPayload.triggerReason).slice(0, 180) : undefined,
      slippageTolerancePct: rawPayload.slippageTolerancePct ? Math.min(Math.max(parseFloat(rawPayload.slippageTolerancePct), 0.1), 10.0) : 1.5
    };

    // Strict schema parse
    const parsed = BitgetOrderPayloadSchema.parse(preprocessed);

    return {
      success: true,
      sanitizedPayload: parsed,
      error: null,
      warnings
    };
  } catch (err: any) {
    let errorMsg = 'Order payload rejected by security filter.';
    if (err instanceof z.ZodError) {
      errorMsg = err.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
    } else if (err.message) {
      errorMsg = err.message;
    }
    return {
      success: false,
      sanitizedPayload: null,
      error: errorMsg,
      warnings
    };
  }
}

/**
 * Validates and sanitizes API credentials payload before in-memory storage or handshake verification.
 */
export function interceptAndSanitizeCredentialsPayload(rawPayload: Record<string, any>): InterceptionResult<ValidatedBitgetCredentialsPayload> {
  const warnings: string[] = [];

  try {
    if (!rawPayload || typeof rawPayload !== 'object') {
      return {
        success: false,
        sanitizedPayload: null,
        error: 'Credentials object is empty.',
        warnings: []
      };
    }

    const apiKey = typeof rawPayload.apiKey === 'string' ? rawPayload.apiKey.trim() : '';
    const secretKey = typeof rawPayload.secretKey === 'string' ? rawPayload.secretKey.trim() : '';
    const passphrase = typeof rawPayload.passphrase === 'string' ? rawPayload.passphrase.trim() : '';
    const environment = rawPayload.environment === 'demo' ? 'demo' : 'live';

    const preprocessed = {
      apiKey,
      secretKey,
      passphrase,
      environment
    };

    const parsed = BitgetCredentialsPayloadSchema.parse(preprocessed);

    return {
      success: true,
      sanitizedPayload: parsed,
      error: null,
      warnings
    };
  } catch (err: any) {
    let errorMsg = 'API Credentials rejected by security guard.';
    if (err instanceof z.ZodError) {
      errorMsg = err.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
    } else if (err.message) {
      errorMsg = err.message;
    }
    return {
      success: false,
      sanitizedPayload: null,
      error: errorMsg,
      warnings
    };
  }
}

/**
 * Validates and sanitizes bot risk control rules before application.
 */
export function interceptAndSanitizeBotRulesPayload(rawPayload: Record<string, any>): InterceptionResult<ValidatedBitgetBotRules> {
  const warnings: string[] = [];

  try {
    if (!rawPayload || typeof rawPayload !== 'object') {
      return {
        success: false,
        sanitizedPayload: null,
        error: 'Bot rules object is empty.',
        warnings: []
      };
    }

    const preprocessed = {
      enabled: Boolean(rawPayload.enabled),
      mode: rawPayload.mode === 'autonomous' ? 'autonomous' : 'semi_auto',
      minAsymmetricScore: Math.min(Math.max(Number(rawPayload.minAsymmetricScore) || 75, 50), 100),
      allocationType: rawPayload.allocationType === 'percent_balance' ? 'percent_balance' : 'fixed_usd',
      allocationValue: Math.max(Number(rawPayload.allocationValue) || 25, 1),
      maxSingleTradeUsd: Math.min(Math.max(Number(rawPayload.maxSingleTradeUsd) || 100, 10), 1000),
      dailyLossLimitPct: Math.min(Math.max(Number(rawPayload.dailyLossLimitPct) || 5.0, 0.5), 20.0),
      slippageTolerancePct: Math.min(Math.max(Number(rawPayload.slippageTolerancePct) || 1.5, 0.1), 5.0),
      stopLossPct: Math.min(Math.max(Number(rawPayload.stopLossPct) || -15, -50), -1),
      takeProfit1Pct: Math.max(Number(rawPayload.takeProfit1Pct) || 100, 1),
      takeProfit2Pct: Math.max(Number(rawPayload.takeProfit2Pct) || 300, 1),
      takeProfit3Pct: Math.max(Number(rawPayload.takeProfit3Pct) || 500, 1),
      requirePassedSecurityAudit: Boolean(rawPayload.requirePassedSecurityAudit ?? true),
      requireWhaleFlowPositive: Boolean(rawPayload.requireWhaleFlowPositive ?? true),
      allowedChains: Array.isArray(rawPayload.allowedChains)
        ? rawPayload.allowedChains.map((c: any) => sanitizeString(String(c)))
        : ['Base', 'Solana', 'Ethereum', 'Arbitrum']
    };

    const parsed = BitgetBotRuleUpdateSchema.parse(preprocessed);

    return {
      success: true,
      sanitizedPayload: parsed,
      error: null,
      warnings
    };
  } catch (err: any) {
    let errorMsg = 'Bot risk rules rejected by safety schema.';
    if (err instanceof z.ZodError) {
      errorMsg = err.issues.map(i => `${i.path.join('.')}: ${i.message}`).join(' | ');
    } else if (err.message) {
      errorMsg = err.message;
    }
    return {
      success: false,
      sanitizedPayload: null,
      error: errorMsg,
      warnings
    };
  }
}

/**
 * Validates order cancellation parameters.
 */
export function interceptAndSanitizeCancelOrderPayload(orderId: string, symbol: string): InterceptionResult<{ orderId: string; symbol: string }> {
  try {
    const cleanId = sanitizeString(orderId);
    const cleanSymbol = sanitizeString(symbol).toUpperCase();

    if (!cleanId || cleanId.length < 2) {
      return {
        success: false,
        sanitizedPayload: null,
        error: 'Invalid Order ID for cancellation.',
        warnings: []
      };
    }

    if (!cleanSymbol || cleanSymbol.length < 3) {
      return {
        success: false,
        sanitizedPayload: null,
        error: 'Invalid trading symbol for cancellation.',
        warnings: []
      };
    }

    return {
      success: true,
      sanitizedPayload: { orderId: cleanId, symbol: cleanSymbol },
      error: null,
      warnings: []
    };
  } catch (err: any) {
    return {
      success: false,
      sanitizedPayload: null,
      error: err.message || 'Order cancellation validation failed.',
      warnings: []
    };
  }
}
