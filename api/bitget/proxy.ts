// api/bitget/proxy.ts
// Hardened Vercel Edge Function for Bitget V2 API Proxy:
// - Requires verified Firebase ID token (never exposes server env Bitget keys to unauthenticated callers)
// - Enforces strict Bitget V2 Spot read/trade endpoint allowlist (zero withdrawals/transfers, zero path traversal)
// - Enforces server-checked Firestore per-user Kill Switch & daily drawdown circuit breaker (never trusts client headers alone)

import firebaseConfig from '../../firebase-applet-config.json';

export const config = {
  runtime: 'edge',
};

const BITGET_API_HOST = 'https://api.bitget.com';

const ALLOWED_BITGET_ENDPOINTS = new Set([
  '/api/v2/public/time',
  '/api/v2/spot/public/symbols',
  '/api/v2/spot/market/tickers',
  '/api/v2/spot/market/orderbook',
  '/api/v2/spot/market/candles',
  '/api/v2/spot/account/assets',
  '/api/v2/spot/account/info',
  '/api/v2/spot/trade/unfilled-orders',
  '/api/v2/spot/trade/history-orders',
  '/api/v2/spot/trade/orderInfo',
  '/api/v2/spot/trade/place-order',
  '/api/v2/spot/trade/cancel-order',
]);

async function createHmacSha256Base64(message: string, secretKey: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  let binary = '';
  const bytes = new Uint8Array(signature);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function verifyFirebaseUserAndRiskState(authHeader: string | null): Promise<{
  uid: string;
  email: string;
  killSwitchEngaged: boolean;
  circuitBreakerTripped: boolean;
} | null> {
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (token.length < 20) return null;

  // Verify token directly against Firebase Identity Toolkit (Edge-compatible cryptographic check)
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(5000),
    }
  );
  if (!lookupRes.ok) return null;
  const lookupJson = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = lookupJson?.users?.[0];
  if (!user?.localId || user.emailVerified !== true) return null;

  // Authoritative per-user Kill Switch & Drawdown check from Firestore
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const riskUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${dbId}/documents/users/${encodeURIComponent(user.localId)}/risk_controls/state`;
  const riskRes = await fetch(riskUrl, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!riskRes.ok) return null;

  const doc = (await riskRes.json()) as { fields?: Record<string, any> };
  const fields = doc.fields;
  if (
    !fields ||
    fields.userId?.stringValue !== user.localId ||
    typeof fields.killSwitchEngaged?.booleanValue !== 'boolean' ||
    typeof fields.circuitBreakerTripped?.booleanValue !== 'boolean'
  ) return null;

  return {
    uid: user.localId,
    email: String(user.email || '').toLowerCase(),
    killSwitchEngaged: fields.killSwitchEngaged.booleanValue,
    circuitBreakerTripped: fields.circuitBreakerTripped.booleanValue,
  };
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const verifiedUser = await verifyFirebaseUserAndRiskState(req.headers.get('authorization'));
  if (!verifiedUser) {
    return new Response(
      JSON.stringify({
        error: 'UNAUTHORIZED',
        msg: 'Verified Firebase Authentication Bearer token is required for Bitget proxy access.',
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const payload = await req.json();
    const { endpoint, method = 'GET', params = {}, body = null, credentials } = payload || {};

    if (!endpoint || typeof endpoint !== 'string' || !ALLOWED_BITGET_ENDPOINTS.has(endpoint)) {
      return new Response(
        JSON.stringify({
          error: 'ENDPOINT_NOT_ALLOWED',
          msg: 'Requested Bitget path is not in the Spot Read/Trade allowlist (withdrawals/transfers blocked).',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const upperMethod = String(method || 'GET').toUpperCase();
    if (!['GET', 'POST'].includes(upperMethod)) {
      return new Response(JSON.stringify({ error: 'INVALID_HTTP_METHOD' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const isTradeMutation = endpoint === '/api/v2/spot/trade/place-order';
    const isCancellationMutation = endpoint === '/api/v2/spot/trade/cancel-order';
    if ((isTradeMutation || isCancellationMutation) && upperMethod !== 'POST') {
      return new Response(JSON.stringify({ error: 'INVALID_HTTP_METHOD' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (isTradeMutation) {
      if (verifiedUser.killSwitchEngaged || req.headers.get('x-kill-switch-engaged') === 'true') {
        return new Response(
          JSON.stringify({
            code: 'EMERGENCY_HALT_ACTIVE',
            msg: 'Server Kill Switch engaged in Firestore: All Bitget order executions are blocked.',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (verifiedUser.circuitBreakerTripped) {
        return new Response(
          JSON.stringify({
            code: 'DAILY_DRAWDOWN_LOCKED',
            msg: 'Daily drawdown circuit breaker tripped in Firestore: New Bitget entries are halted.',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (!body?.clientOid || typeof body.clientOid !== 'string') {
        return new Response(
          JSON.stringify({
            code: 'CLIENT_OID_REQUIRED',
            msg: 'Idempotent clientOid is required for spot order placement.',
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({
        code: 'TRUSTED_RISK_STORE_REQUIRED',
        msg: 'Live orders are disabled because current Firestore risk controls are editable by the signed-in user. No exchange request was sent.',
      }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    }
    if (isCancellationMutation) {
      return new Response(JSON.stringify({
        code: 'TRUSTED_RISK_STORE_REQUIRED',
        msg: 'Live order cancellation is disabled because this deployment has no server-owned risk and execution service. No exchange request was sent.',
      }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    }

    const adminEmails = new Set(
      String(process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    );
    const mayUseServerCredentials = adminEmails.has(String(verifiedUser.email || '').toLowerCase());
    const apiKey = credentials?.apiKey || (mayUseServerCredentials ? process.env.BITGET_API_KEY : '');
    const secretKey = credentials?.secretKey || (mayUseServerCredentials ? process.env.BITGET_SECRET_KEY : '');
    const passphrase = credentials?.passphrase || (mayUseServerCredentials ? process.env.BITGET_PASSPHRASE : '');

    if (!apiKey || !secretKey || !passphrase) {
      return new Response(
        JSON.stringify({
          error: 'BITGET_CREDENTIALS_REQUIRED',
          msg: 'Missing Bitget API Key, Secret, or Passphrase.',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const qs = params && Object.keys(params).length > 0 ? new URLSearchParams(params).toString() : '';
    const bodyStr = body ? JSON.stringify(body) : '';
    const timestamp = Date.now().toString();
    const prehash = `${timestamp}${upperMethod}${endpoint}${qs ? `?${qs}` : ''}${bodyStr}`;
    const sign = await createHmacSha256Base64(prehash, secretKey);

    const targetUrl = `${BITGET_API_HOST}${endpoint}${qs ? `?${qs}` : ''}`;
    const upstreamRes = await fetch(targetUrl, {
      method: upperMethod,
      headers: {
        'ACCESS-KEY': apiKey,
        'ACCESS-SIGN': sign,
        'ACCESS-TIMESTAMP': timestamp,
        'ACCESS-PASSPHRASE': passphrase,
        'Content-Type': 'application/json',
        locale: 'en-US',
      },
      body: upperMethod !== 'GET' && bodyStr ? bodyStr : undefined,
      signal: AbortSignal.timeout(8000),
    });

    const responseText = await upstreamRes.text();
    let responseData: unknown;
    try {
      responseData = JSON.parse(responseText);
    } catch {
      return new Response(JSON.stringify({ error: 'BITGET_INVALID_RESPONSE', status: upstreamRes.status }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(responseData), {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json',
        'X-Bitget-Proxy-Version': 'v3.3-hardened',
      },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        error: 'BITGET_PROXY_ERROR',
        message: err?.message || 'Failed to proxy request to Bitget',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
