/**
 * Golden Germ Hunter v3.1 — Bitget V2 HMAC-SHA256 Request Signer
 * 
 * Signature Specification (Bitget V2):
 * Prehash String: {timestamp}{METHOD}{requestPath}{?queryString}{body}
 * 
 * Security Guardrails:
 * - Timestamp Skew Check: Strictly enforces < 30,000ms clock divergence.
 * - Zero-Persistence In-Memory Handling: Secrets are never saved to disk or logs.
 * - Exponential Backoff: Built-in retry handler for 429 and 5xx rate limits.
 */

import { killSwitch } from './killSwitch';

export type BitgetCredentials = {
  apiKey: string;
  secretKey: string;
  passphrase: string;
};

export type HttpMethod = 'GET' | 'POST' | 'DELETE' | 'PUT';

export interface BitgetFetchOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  clientTimestamp?: number;
}

/**
 * Validates that the timestamp divergence is within the acceptable 30-second window.
 * Throws an explicit error if clock skew exceeds 30s.
 */
export function validateTimestampSkew(timestampMs: number, maxSkewMs: number = 30000): void {
  const currentMs = Date.now();
  const diffMs = Math.abs(currentMs - timestampMs);
  if (diffMs > maxSkewMs) {
    throw new Error(
      `TIMESTAMP_SKEW_EXCEEDED: Clock divergence is ${Math.round(diffMs / 1000)}s, exceeding the strict ${Math.round(maxSkewMs / 1000)}s security ceiling. Please synchronize system time.`
    );
  }
}

/**
 * Generates the Bitget V2 prehash string with exact concatenation:
 * {timestamp}{METHOD}{requestPath}{?queryString}{body}
 */
export function buildBitgetPrehash(
  timestamp: string | number,
  method: HttpMethod,
  requestPath: string,
  queryString: string = '',
  body: string = ''
): string {
  const cleanQs = queryString ? (queryString.startsWith('?') ? queryString : `?${queryString}`) : '';
  return `${timestamp}${method.toUpperCase()}${requestPath}${cleanQs}${body}`;
}

/**
 * Creates HMAC-SHA256 Base64 signature.
 * Works seamlessly in both browser (WebCrypto subtle) and Node.js environments.
 */
export async function signBitget(
  method: HttpMethod,
  path: string,
  timestamp: number | string,
  queryString: string,
  body: string,
  secretKey: string
): Promise<string> {
  const timestampNum = typeof timestamp === 'string' ? parseInt(timestamp, 10) : timestamp;
  validateTimestampSkew(timestampNum, 30000);

  const prehash = buildBitgetPrehash(timestamp, method, path, queryString, body);

  // Check WebCrypto (browser or Node 18+)
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(secretKey);
    const cryptoKey = await globalThis.crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signatureBuffer = await globalThis.crypto.subtle.sign(
      'HMAC',
      cryptoKey,
      encoder.encode(prehash)
    );
    
    // Base64 encode signature buffer
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(signatureBuffer).toString('base64');
    } else {
      const bytes = new Uint8Array(signatureBuffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    }
  }

  // Fallback to Node.js 'crypto' module if WebCrypto subtle is unavailable
  try {
    const nodeCrypto = await import('crypto');
    return nodeCrypto
      .createHmac('sha256', secretKey)
      .update(prehash)
      .digest('base64');
  } catch (err) {
    throw new Error('HMAC-SHA256 signing engine is unavailable in the current runtime.');
  }
}

/**
 * Synchronous sign helper for Node.js environments
 */
export function signBitgetSync(
  method: HttpMethod,
  path: string,
  timestamp: number | string,
  queryString: string,
  body: string,
  secretKey: string
): string {
  const timestampNum = typeof timestamp === 'string' ? parseInt(timestamp, 10) : timestamp;
  validateTimestampSkew(timestampNum, 30000);

  const prehash = buildBitgetPrehash(timestamp, method, path, queryString, body);

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodeCrypto = require('crypto');
    return nodeCrypto
      .createHmac('sha256', secretKey)
      .update(prehash)
      .digest('base64');
  } catch {
    throw new Error('signBitgetSync is only supported in Node.js runtime environments. Use async signBitget in browser.');
  }
}

/**
 * Production-ready Fetch wrapper with:
 * - HMAC-SHA256 signing
 * - Timestamp skew guard (<30s)
 * - Exponential backoff on 429/5xx
 * - Strict header construction
 */
export async function bitgetFetch(
  creds: BitgetCredentials,
  method: HttpMethod,
  path: string,
  params?: Record<string, any>,
  body?: Record<string, any>,
  opts?: BitgetFetchOptions
) {
  // Emergency Kill Switch Guard: immediately blocks outbound execution if engaged
  killSwitch.assertTradingAllowed();

  const maxRetries = opts?.maxRetries ?? 3;
  const baseDelayMs = opts?.baseDelayMs ?? 800;

  const qs = params ? new URLSearchParams(params).toString() : '';
  const bodyStr = body ? JSON.stringify(body) : '';

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const timestampMs = Date.now();
    
    // Strict Skew check
    validateTimestampSkew(timestampMs, 30000);
    const timestamp = timestampMs.toString();

    const sign = await signBitget(
      method,
      path,
      timestampMs,
      qs,
      bodyStr,
      creds.secretKey
    );

    const headers: Record<string, string> = {
      'ACCESS-KEY': creds.apiKey,
      'ACCESS-SIGN': sign,
      'ACCESS-TIMESTAMP': timestamp,
      'ACCESS-PASSPHRASE': creds.passphrase,
      'Content-Type': 'application/json',
      'locale': 'en-US'
    };

    const url = `https://api.bitget.com${path}${qs ? `?${qs}` : ''}`;

    try {
      const res = await fetch(url, {
        method,
        headers,
        body: bodyStr || undefined,
      });

      // Rate limit or server error → retry with backoff
      if (res.status === 429 || res.status >= 500) {
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 100);
        await new Promise((r) => setTimeout(r, delay));
        lastError = new Error(`Bitget transient error: ${res.status}`);
        continue;
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Bitget error ${res.status}: ${text}`);
      }

      return await res.json();
    } catch (err: any) {
      lastError = err as Error;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  throw lastError || new Error('Bitget request failed after retries');
}

/**
 * Convenience helpers for common Spot Market endpoints
 */

export async function getAccountBalance(creds: BitgetCredentials) {
  return bitgetFetch(creds, 'GET', '/api/v2/spot/account/assets');
}

export async function placeSpotOrder(
  creds: BitgetCredentials,
  symbol: string,
  side: 'BUY' | 'SELL',
  type: 'LIMIT' | 'MARKET',
  quantity: string,
  price?: string
) {
  const body: Record<string, any> = {
    symbol,
    side,
    orderType: type,
    size: quantity,
  };
  if (price && type === 'LIMIT') body.price = price;

  return bitgetFetch(creds, 'POST', '/api/v2/spot/trade/place-order', undefined, body);
}

export async function cancelSpotOrder(
  creds: BitgetCredentials,
  symbol: string,
  orderId: string
) {
  return bitgetFetch(
    creds,
    'POST',
    '/api/v2/spot/trade/cancel-order',
    undefined,
    { symbol, orderId }
  );
}
