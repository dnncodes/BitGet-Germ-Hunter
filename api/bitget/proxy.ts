// api/bitget/proxy.ts
// Production Vercel Edge Function for Bitget V2 API Proxy with HMAC-SHA256 & Circuit Breaker
export const config = {
  runtime: 'edge',
};

const BITGET_API_HOST = 'https://api.bitget.com';

// WebCrypto HMAC SHA-256 for Edge runtime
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
  
  // Convert ArrayBuffer to Base64 in Edge runtime
  let binary = '';
  const bytes = new Uint8Array(signature);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Emergency Kill Switch Header Check
  const killSwitchEngaged = req.headers.get('x-kill-switch-engaged');
  if (killSwitchEngaged === 'true' || killSwitchEngaged === '1') {
    return new Response(JSON.stringify({
      code: 'EMERGENCY_HALT_ACTIVE',
      msg: 'Circuit Breaker engaged: All automated Bitget trade executions are blocked by the Kill Switch.'
    }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const payload = await req.json();
    const { endpoint, method = 'GET', params = {}, body = null, credentials } = payload;

    if (!endpoint || typeof endpoint !== 'string') {
      return new Response(JSON.stringify({ error: 'MISSING_ENDPOINT' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Determine credentials: either from request body or server-side env
    const apiKey = credentials?.apiKey || process.env.BITGET_API_KEY;
    const secretKey = credentials?.secretKey || process.env.BITGET_SECRET_KEY;
    const passphrase = credentials?.passphrase || process.env.BITGET_PASSPHRASE;

    if (!apiKey || !secretKey || !passphrase) {
      return new Response(JSON.stringify({
        error: 'BITGET_CREDENTIALS_REQUIRED',
        msg: 'Missing Bitget API Key, Secret, or Passphrase. Please configure in Vault or environment variables.'
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Construct query string & body string
    const qs = Object.keys(params).length > 0 ? new URLSearchParams(params).toString() : '';
    const bodyStr = body ? JSON.stringify(body) : '';
    const timestamp = Date.now().toString();

    // Bitget V2 pre-hash string: {timestamp}{method}{requestPath}{?queryString}{body}
    const prehash = `${timestamp}${method.toUpperCase()}${endpoint}${qs ? `?${qs}` : ''}${bodyStr}`;
    const sign = await createHmacSha256Base64(prehash, secretKey);

    const targetUrl = `${BITGET_API_HOST}${endpoint}${qs ? `?${qs}` : ''}`;

    const headers: Record<string, string> = {
      'ACCESS-KEY': apiKey,
      'ACCESS-SIGN': sign,
      'ACCESS-TIMESTAMP': timestamp,
      'ACCESS-PASSPHRASE': passphrase,
      'Content-Type': 'application/json',
      'locale': 'en-US'
    };

    const upstreamRes = await fetch(targetUrl, {
      method: method.toUpperCase(),
      headers,
      body: method.toUpperCase() !== 'GET' && bodyStr ? bodyStr : undefined
    });

    const responseData = await upstreamRes.json();

    return new Response(JSON.stringify(responseData), {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json',
        'X-Bitget-Proxy-Version': 'v3.2'
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({
      error: 'BITGET_PROXY_ERROR',
      message: err?.message || 'Failed to proxy request to Bitget'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
