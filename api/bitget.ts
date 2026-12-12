// api/bitget.ts
// Hardened Bitget Spot V2 client helper with accurate V2 paths, required clientOid,
// and safe retry semantics (never blindly retries non-idempotent order placements).

import crypto from 'node:crypto';

export type BitgetCredentials = {
  apiKey: string;
  secretKey: string;
  passphrase: string;
};

type HttpMethod = 'GET' | 'POST' | 'DELETE';

function signBitget(
  method: HttpMethod,
  path: string,
  timestamp: string,
  queryString: string,
  body: string,
  secretKey: string
): string {
  const prehash = `${timestamp}${method.toUpperCase()}${path}${queryString ? `?${queryString}` : ''}${body}`;
  return crypto.createHmac('sha256', secretKey).update(prehash).digest('base64');
}

export async function bitgetFetch(
  creds: BitgetCredentials,
  method: HttpMethod,
  path: string,
  params?: Record<string, string>,
  body?: Record<string, unknown>,
  opts?: { maxRetries?: number; baseDelayMs?: number; allowRetryOnPost?: boolean }
) {
  // Never blindly retry POST order placement unless explicitly idempotent
  const maxRetries = method === 'POST' && !opts?.allowRetryOnPost ? 0 : (opts?.maxRetries ?? 3);
  const baseDelayMs = opts?.baseDelayMs ?? 800;

  const qs = params ? new URLSearchParams(params).toString() : '';
  const bodyStr = body ? JSON.stringify(body) : '';
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const timestamp = Date.now().toString();
    const sign = signBitget(method, path, timestamp, qs, bodyStr, creds.secretKey);
    const url = `https://api.bitget.com${path}${qs ? `?${qs}` : ''}`;

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'ACCESS-KEY': creds.apiKey,
          'ACCESS-SIGN': sign,
          'ACCESS-TIMESTAMP': timestamp,
          'ACCESS-PASSPHRASE': creds.passphrase,
          'Content-Type': 'application/json',
          locale: 'en-US',
        },
        body: method !== 'GET' && bodyStr ? bodyStr : undefined,
        signal: AbortSignal.timeout(8000),
      });

      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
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
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  throw lastError || new Error('Bitget request failed');
}

export async function getAccountBalance(creds: BitgetCredentials) {
  return bitgetFetch(creds, 'GET', '/api/v2/spot/account/assets');
}

export async function placeSpotOrder(
  creds: BitgetCredentials,
  symbol: string,
  side: 'buy' | 'sell',
  orderType: 'limit' | 'market',
  size: string,
  clientOid: string,
  price?: string
) {
  if (!clientOid || clientOid.trim().length < 6) {
    throw new Error('clientOid is required for idempotent Bitget V2 spot order placement.');
  }
  const body: Record<string, string> = {
    symbol: symbol.toUpperCase(),
    side,
    orderType,
    size,
    clientOid: clientOid.trim(),
  };
  if (orderType === 'limit' && price) {
    body.price = price;
    body.force = 'gtc';
  }
  return bitgetFetch(creds, 'POST', '/api/v2/spot/trade/place-order', undefined, body, {
    maxRetries: 0,
    allowRetryOnPost: false,
  });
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
    { symbol: symbol.toUpperCase(), orderId },
    { maxRetries: 0, allowRetryOnPost: false }
  );
}
