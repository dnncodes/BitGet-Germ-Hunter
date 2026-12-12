// api/security/audit.ts
// Production-grade Vercel Edge Function for GoPlus Security Token Auditing
// Enforces GoPlus App Key + App Secret SHA-1 Bearer auth, Solana Base58 case preservation,
// exact decimal-to-percent tax scaling, and strict fail-closed responses.

import { normalizeTaxToPercent } from '../../src/engine/quantEngine';

export const config = {
  runtime: 'edge',
};

const CHAIN_MAP: Record<string, string> = {
  '1': '1',
  ethereum: '1',
  eth: '1',
  '56': '56',
  bsc: '56',
  binance: '56',
  '8453': '8453',
  base: '8453',
  '42161': '42161',
  arbitrum: '42161',
  '137': '137',
  polygon: '137',
  '10': '10',
  optimism: '10',
  solana: 'solana',
  sol: 'solana',
};

function isAddressValid(address: string, chain: string): boolean {
  if (chain === 'solana') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  }
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

async function sha1HexEdge(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getEdgeGoPlusBearerToken(): Promise<string | null> {
  const appKey = (process.env.GOPLUS_API_KEY || process.env.GOPLUS_APP_KEY || '').trim();
  const appSecret = (process.env.GOPLUS_SECRET_KEY || process.env.GOPLUS_APP_SECRET || '').trim();
  if (appKey.length < 6 || appSecret.length < 6) return null;

  try {
    const time = Math.floor(Date.now() / 1000);
    const sign = await sha1HexEdge(`${appKey}${time}${appSecret}`);
    const res = await fetch('https://api.gopluslabs.io/api/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ app_key: appKey, time, sign }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { code?: number; result?: { access_token?: string } };
    return json?.code === 1 && json?.result?.access_token ? json.result.access_token : null;
  } catch {
    return null;
  }
}

function parseFlag(val: unknown): boolean | null {
  if (val === true || val === 1 || val === '1' || val === 'true') return true;
  if (val === false || val === 0 || val === '0' || val === 'false') return false;
  return null;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let address: string | null = null;
  let chain: string | null = null;

  if (req.method === 'GET') {
    const { searchParams } = new URL(req.url);
    address = searchParams.get('address');
    chain = searchParams.get('chain') || '1';
  } else {
    try {
      const body = await req.json();
      address = body.address;
      chain = body.chain || '1';
    } catch {
      return new Response(JSON.stringify({ error: 'INVALID_JSON_BODY' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  if (!address || typeof address !== 'string') {
    return new Response(JSON.stringify({ error: 'MISSING_CONTRACT_ADDRESS' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const normalizedChain = (chain || '1').trim().toLowerCase();
  const goPlusChainId = CHAIN_MAP[normalizedChain];
  if (!goPlusChainId) {
    return new Response(JSON.stringify({ error: 'UNSUPPORTED_CHAIN', passed: false }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Preserve case for Solana Base58 mint addresses; lowercase EVM hex addresses
  const cleanAddress = goPlusChainId === 'solana' ? address.trim() : address.trim().toLowerCase();
  if (!isAddressValid(cleanAddress, goPlusChainId)) {
    return new Response(JSON.stringify({ error: 'INVALID_ADDRESS_FORMAT', passed: false }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encodedAddr = encodeURIComponent(cleanAddress);
  const targetUrl =
    goPlusChainId === 'solana'
      ? `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodedAddr}`
      : `https://api.gopluslabs.io/api/v1/token_security/${encodeURIComponent(goPlusChainId)}?contract_addresses=${encodedAddr}`;

  try {
    const bearer = await getEdgeGoPlusBearerToken();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'GoldenGermHunter-Edge/3.3',
    };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;

    let goplusRes: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      goplusRes = await fetch(targetUrl, { headers });
      if (goplusRes.status !== 429 && goplusRes.status < 500) break;
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }

    if (!goplusRes || !goplusRes.ok) {
      return new Response(
        JSON.stringify({
          error: 'UPSTREAM_GOPLUS_ERROR',
          auditStatus: 'FAILED',
          passed: false,
          score: 0,
          status: goplusRes?.status || 502,
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const rawData = (await goplusRes.json()) as {
      code?: number;
      result?: Record<string, Record<string, any>>;
    };

    const resultMap = rawData?.code === 1 && rawData.result ? rawData.result : null;
    const tokenData =
      resultMap?.[cleanAddress] ||
      resultMap?.[cleanAddress.toLowerCase()] ||
      null;

    // STRICT FAIL-CLOSED: Unindexed or empty GoPlus payload MUST NOT pass
    if (!tokenData || Object.keys(tokenData).length === 0) {
      return new Response(
        JSON.stringify({
          contractAddress: cleanAddress,
          chain: normalizedChain,
          chainId: goPlusChainId,
          auditStatus: 'UNVERIFIED',
          passed: false,
          score: 0,
          riskBadge: 'RED_HIGH_RISK',
          badgeLabel: 'UNVERIFIED / FAIL-CLOSED',
          findings: ['FAIL_CLOSED: Contract not indexed or returned empty GoPlus record.'],
          auditedAt: Date.now(),
          provenance: 'GOPLUS_FAIL_CLOSED',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const isSolana = goPlusChainId === 'solana';
    const isHoneypot = isSolana
      ? parseFlag(tokenData?.non_transferable) === true ||
        parseFlag(tokenData?.closable?.status) === true ||
        parseFlag(tokenData?.balance_mutable_authority?.status) === true
      : parseFlag(tokenData.is_honeypot);

    if (isHoneypot === null) {
      return new Response(
        JSON.stringify({
          contractAddress: cleanAddress,
          chain: normalizedChain,
          chainId: goPlusChainId,
          auditStatus: 'UNVERIFIED',
          passed: false,
          score: 0,
          riskBadge: 'RED_HIGH_RISK',
          badgeLabel: 'INCOMPLETE AUDIT',
          findings: ['FAIL_CLOSED: GoPlus response omitted honeypot verification field.'],
          auditedAt: Date.now(),
          provenance: 'GOPLUS_FAIL_CLOSED',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const buyTax = isSolana
      ? normalizeTaxToPercent(tokenData?.transfer_fee?.current_fee_rate ?? tokenData?.transfer_fee?.maximum_fee, true) ?? 0
      : normalizeTaxToPercent(tokenData.buy_tax, true);
    const sellTax = isSolana
      ? buyTax
      : normalizeTaxToPercent(tokenData.sell_tax, true);
    const isMintable = isSolana
      ? parseFlag(tokenData?.mintable?.status) === true
      : parseFlag(tokenData.is_mintable) === true;
    const isOpenSource = isSolana ? true : parseFlag(tokenData.is_open_source) === true;
    const isProxy = isSolana ? false : parseFlag(tokenData.is_proxy) === true;
    const cannotSellAll = isSolana
      ? parseFlag(tokenData?.non_transferable) === true
      : parseFlag(tokenData.cannot_sell_all) === true;
    const slippageModifiable = isSolana ? false : parseFlag(tokenData.slippage_modifiable) === true;
    const isBlacklisted = isSolana
      ? parseFlag(tokenData?.freezable?.status) === true
      : parseFlag(tokenData.is_blacklisted) === true;
    const ownerAddress = typeof tokenData.owner_address === 'string' ? tokenData.owner_address : '';
    const isRenounced = isSolana
      ? !isMintable && !isBlacklisted
      : !ownerAddress || ownerAddress === '0x0000000000000000000000000000000000000000';

    const findings: string[] = [];
    let score = 100;

    if (isHoneypot) {
      score -= 85;
      findings.push('CRITICAL: Confirmed honeypot detected by GoPlus.');
    }
    if (buyTax === null || sellTax === null) {
      score -= 30;
      findings.push('INCOMPLETE: Buy or sell tax missing from GoPlus.');
    } else {
      if (buyTax > 10) {
        score -= 30;
        findings.push(`HIGH TAX: Buy tax is excessive at ${buyTax.toFixed(1)}%.`);
      } else if (buyTax > 5) {
        score -= 15;
        findings.push(`EXCESSIVE TAX: Buy tax is ${buyTax.toFixed(1)}% (> 5% sniper gate).`);
      }
      if (sellTax > 10) {
        score -= 30;
        findings.push(`HIGH TAX: Sell tax is excessive at ${sellTax.toFixed(1)}%.`);
      } else if (sellTax > 5) {
        score -= 15;
        findings.push(`EXCESSIVE TAX: Sell tax is ${sellTax.toFixed(1)}% (> 5% sniper gate).`);
      }
    }
    if (isMintable) {
      score -= 20;
      findings.push('INFLATION RISK: Contract possesses minting capabilities.');
    }
    if (cannotSellAll) {
      score -= 35;
      findings.push('SELL RESTRICTION: Holders cannot sell 100% of tokens.');
    }
    if (slippageModifiable) {
      score -= 18;
      findings.push('HONEYPOT VECTOR: Contract owner can modify slippage/taxes dynamically.');
    }
    if (!isOpenSource) {
      score -= 25;
      findings.push('UNVERIFIED CODE: Contract source code is not verified.');
    }
    if (!isRenounced) {
      score -= 10;
      findings.push(`ACTIVE ADMIN: Contract ownership not renounced (${ownerAddress.slice(0, 8)}...).`);
    }

    const finalScore = Math.max(0, Math.min(100, score));
    const passed =
      finalScore >= 70 &&
      !isHoneypot &&
      !cannotSellAll &&
      buyTax !== null &&
      sellTax !== null &&
      buyTax <= 5 &&
      sellTax <= 5;

    const riskBadge = finalScore >= 80 && passed ? 'GREEN_VERIFIED' : finalScore >= 50 ? 'YELLOW_CENTRALIZED' : 'RED_HIGH_RISK';
    const badgeLabel = finalScore >= 80 && passed ? 'CLEAN AUDIT' : finalScore >= 50 ? 'CAUTION' : 'HIGH RISK / RUG';

    return new Response(
      JSON.stringify({
        contractAddress: cleanAddress,
        chain: normalizedChain,
        chainId: goPlusChainId,
        auditStatus: 'VERIFIED',
        is_honeypot: isHoneypot,
        buy_tax: buyTax,
        sell_tax: sellTax,
        is_mintable: isMintable,
        owner_address: ownerAddress,
        is_renounced: isRenounced,
        is_open_source: isOpenSource,
        is_proxy: isProxy,
        cannot_sell_all: cannotSellAll,
        slippage_modifiable: slippageModifiable,
        is_blacklisted: isBlacklisted,
        score: finalScore,
        passed,
        riskBadge,
        badgeLabel,
        findings,
        auditedAt: Date.now(),
        provenance: bearer ? 'GOPLUS_RPC_EDGE_AUTHENTICATED' : 'GOPLUS_RPC_EDGE_GROUNDED',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 's-maxage=300, stale-while-revalidate=60',
          'X-Audit-Provenance': 'GoPlus-Security-Live',
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        error: 'EDGE_EXECUTION_FAILURE',
        auditStatus: 'FAILED',
        passed: false,
        score: 0,
        message: err?.message || 'Unknown network error',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
