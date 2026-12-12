// api/mcp/grounding.ts
// Model Context Protocol (MCP) Grounding Bridge
// Queries on-chain DexScreener + authenticated GoPlus Security API with strict fail-closed handling.

import { normalizeTaxToPercent } from '../../src/engine/quantEngine';

export const config = {
  runtime: 'edge',
};

interface McpGroundingRequest {
  contractAddress: string;
  chain?: string;
  ticker?: string;
}

const CHAIN_MAP: Record<string, string> = {
  ethereum: '1',
  eth: '1',
  '1': '1',
  bsc: '56',
  '56': '56',
  base: '8453',
  '8453': '8453',
  arbitrum: '42161',
  '42161': '42161',
  polygon: '137',
  '137': '137',
  optimism: '10',
  '10': '10',
  solana: 'solana',
  sol: 'solana',
};

async function sha1HexEdge(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getEdgeGoPlusBearer(): Promise<string | null> {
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

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { contractAddress, chain = 'ethereum', ticker = '' } = (await req.json()) as McpGroundingRequest;
    if (!contractAddress || typeof contractAddress !== 'string') {
      return new Response(JSON.stringify({ error: 'CONTRACT_ADDRESS_REQUIRED' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const goPlusChainId = CHAIN_MAP[chain.trim().toLowerCase()] || '1';
    const isSolana = goPlusChainId === 'solana';
    const cleanAddress = isSolana ? contractAddress.trim() : contractAddress.trim().toLowerCase();
    const validAddr = isSolana
      ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleanAddress)
      : /^0x[a-f0-9]{40}$/.test(cleanAddress);

    if (!validAddr) {
      return new Response(JSON.stringify({ error: 'INVALID_CONTRACT_ADDRESS' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const encodedAddr = encodeURIComponent(cleanAddress);
    const dexRes = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${encodedAddr}`, {
      headers: { Accept: 'application/json' },
    });

    let liveDexData: any = null;
    if (dexRes.ok) {
      const dexJson = await dexRes.json();
      liveDexData = dexJson?.pairs?.[0] || null;
    }

    const bearer = await getEdgeGoPlusBearer();
    const goplusHeaders: Record<string, string> = { Accept: 'application/json' };
    if (bearer) goplusHeaders.Authorization = `Bearer ${bearer}`;

    const goplusUrl = isSolana
      ? `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodedAddr}`
      : `https://api.gopluslabs.io/api/v1/token_security/${encodeURIComponent(goPlusChainId)}?contract_addresses=${encodedAddr}`;

    let liveGoData: any = null;
    const goRes = await fetch(goplusUrl, { headers: goplusHeaders });
    if (goRes.ok) {
      const goJson = await goRes.json();
      if (goJson?.code === 1 && goJson?.result) {
        liveGoData = goJson.result[cleanAddress] || goJson.result[cleanAddress.toLowerCase()] || null;
      }
    }

    const priceUsd = liveDexData?.priceUsd ? parseFloat(liveDexData.priceUsd) : 0;
    const liquidityUsd = liveDexData?.liquidity?.usd || 0;
    const fdv = liveDexData?.fdv || 0;
    const volume24h = liveDexData?.volume?.h24 || 0;

    const hasSecurityData = Boolean(liveGoData && Object.keys(liveGoData).length > 0);
    const isHoneypot = !hasSecurityData
      ? null
      : isSolana
        ? liveGoData?.non_transferable === '1' || liveGoData?.closable?.status === '1'
        : liveGoData?.is_honeypot === '1' || liveGoData?.is_honeypot === true;

    const buyTax = !hasSecurityData
      ? null
      : isSolana
        ? normalizeTaxToPercent(liveGoData?.transfer_fee?.current_fee_rate, true) ?? 0
        : normalizeTaxToPercent(liveGoData?.buy_tax, true);
    const sellTax = !hasSecurityData
      ? null
      : isSolana
        ? buyTax
        : normalizeTaxToPercent(liveGoData?.sell_tax, true);
    const isMintable = hasSecurityData
      ? isSolana
        ? liveGoData?.mintable?.status === '1'
        : liveGoData?.is_mintable === '1' || liveGoData?.is_mintable === true
      : null;
    const isOpenSource = hasSecurityData
      ? isSolana
        ? true
        : liveGoData?.is_open_source === '1' || liveGoData?.is_open_source === true
      : null;

    // Strict fail-closed verdict
    const passed =
      hasSecurityData &&
      isHoneypot === false &&
      buyTax !== null &&
      sellTax !== null &&
      buyTax <= 5 &&
      sellTax <= 5;

    const citations: string[] = [];
    if (liveDexData?.url) citations.push(liveDexData.url);
    else citations.push(`https://dexscreener.com/search?q=${encodedAddr}`);
    citations.push(`https://gopluslabs.io/token-security-detail/${encodedAddr}?chain_id=${goPlusChainId}`);
    if (goPlusChainId === '1') citations.push(`https://etherscan.io/token/${encodedAddr}`);
    else if (goPlusChainId === '56') citations.push(`https://bscscan.com/token/${encodedAddr}`);
    else if (goPlusChainId === '8453') citations.push(`https://basescan.org/token/${encodedAddr}`);
    else if (goPlusChainId === 'solana') citations.push(`https://solscan.io/token/${encodedAddr}`);

    const hasOnChainMetrics = priceUsd > 0 && liquidityUsd > 0;
    const confidenceBadge = hasOnChainMetrics && hasSecurityData ? 'RPC-LIVE' : 'UNVERIFIED';

    return new Response(
      JSON.stringify({
        ticker: (liveDexData?.baseToken?.symbol || ticker || 'TOKEN').toUpperCase(),
        name: liveDexData?.baseToken?.name || 'Unknown Token',
        contractAddress: cleanAddress,
        chain,
        confidenceBadge,
        deterministicMetrics: {
          priceUsd,
          liquidityUsd,
          fdv,
          volume24h,
          pairAddress: liveDexData?.pairAddress || null,
          dexId: liveDexData?.dexId || 'unknown',
        },
        securityAudit: {
          auditStatus: hasSecurityData ? 'VERIFIED' : 'UNVERIFIED',
          isHoneypot,
          buyTax,
          sellTax,
          isMintable,
          isOpenSource,
          passed,
        },
        sourceLinks: citations,
        groundedAt: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 's-maxage=60, stale-while-revalidate=30',
          'X-MCP-Grounded': 'true',
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        error: 'MCP_GROUNDING_FAILED',
        message: err?.message || 'Grounding aggregation failed',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
