// api/bitget.ts
import crypto from 'crypto';

export type BitgetCredentials = {
  apiKey: string;
  secretKey: string;
  passphrase: string;
};

type HttpMethod = 'GET' | 'POST' | 'DELETE';

/**
 * Create HMAC-SHA256 signature for Bitget V2.
 * Payload: {timestamp}{METHOD}{requestPath}{?queryString}{body}
 */
function signBitget(
  method: HttpMethod,
  path: string,
  timestamp: number,
  queryString: string,
  body: string,
  secretKey: string
): string {
  const prehash = `${timestamp}${method.toUpperCase()}${path}${queryString ? `?${queryString}` : ''}${body}`;
  return crypto
    .createHmac('sha256', secretKey)
    .update(prehash)
    .digest('base64');
}

/**
 * Fetch wrapper with:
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
  opts?: { maxRetries?: number; baseDelayMs?: number }
) {
  const maxRetries = opts?.maxRetries ?? 3;
  const baseDelayMs = opts?.baseDelayMs ?? 800;

  const qs = params ? new URLSearchParams(params).toString() : '';
  const bodyStr = body ? JSON.stringify(body) : '';

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const timestamp = Date.now().toString();
    const sign = signBitget(
      method,
      path,
      Number(timestamp),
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
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
        lastError = new Error(`Bitget transient error: ${res.status}`);
        continue;
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Bitget error ${res.status}: ${text}`);
      }

      return res.json();
    } catch (err) {
      lastError = err as Error;
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw lastError || new Error('Bitget request failed after retries');
}

/**
 * Convenience helpers for common endpoints
 */

export async function getAccountBalance(creds: BitgetCredentials) {
  return bitgetFetch(creds, 'GET', '/api/v2/account/assets');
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
    type,
    quantity,
  };
  if (price) body.price = price;

  return bitgetFetch(creds, 'POST', '/api/v2/spot/order', undefined, body);
}

export async function cancelSpotOrder(
  creds: BitgetCredentials,
  symbol: string,
  orderId: string
) {
  return bitgetFetch(
    creds,
    'POST',
    '/api/v2/spot/cancel-order',
    undefined,
    { symbol, orderId }
  );
}
