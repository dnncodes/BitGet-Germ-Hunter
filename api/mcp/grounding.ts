// api/mcp/grounding.ts
// Model Context Protocol (MCP) Grounding Bridge
// Queries on-chain DexScreener RPC + GoPlus Security API to produce deterministic grounded context
// with verifiable citation URLs for LLM narrative generation.

export const config = {
  runtime: 'edge',
};

interface McpGroundingRequest {
  contractAddress: string;
  chain?: string;
  ticker?: string;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const { contractAddress, chain = 'ethereum', ticker = '' } = (await req.json()) as McpGroundingRequest;

    if (!contractAddress) {
      return new Response(JSON.stringify({ error: 'CONTRACT_ADDRESS_REQUIRED' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cleanAddress = contractAddress.trim().toLowerCase();

    // 1. Fetch live DexScreener pair data
    const dexscreenerUrl = `https://api.dexscreener.com/latest/dex/tokens/${cleanAddress}`;
    const dexRes = await fetch(dexscreenerUrl, {
      headers: { 'Accept': 'application/json' }
    });

    let liveDexData: any = null;
    if (dexRes.ok) {
      const dexJson = await dexRes.json();
      liveDexData = dexJson?.pairs?.[0] || null;
    }

    // 2. Fetch live GoPlus security audit
    const goPlusChainId = chain.toLowerCase() === 'bsc' ? '56' : chain.toLowerCase() === 'base' ? '8453' : '1';
    const goplusUrl = `https://api.gopluslabs.io/api/v1/token_security/${goPlusChainId}?contract_addresses=${cleanAddress}`;
    const goRes = await fetch(goplusUrl, {
      headers: { 'Accept': 'application/json' }
    });

    let liveGoData: any = null;
    if (goRes.ok) {
      const goJson = await goRes.json();
      liveGoData = goJson?.result?.[cleanAddress] || null;
    }

    // Determine deterministic metrics
    const priceUsd = liveDexData?.priceUsd ? parseFloat(liveDexData.priceUsd) : 0;
    const liquidityUsd = liveDexData?.liquidity?.usd || 0;
    const fdv = liveDexData?.fdv || 0;
    const volume24h = liveDexData?.volume?.h24 || 0;

    const isHoneypot = liveGoData?.is_honeypot === '1' || liveGoData?.is_honeypot === true;
    const buyTax = liveGoData?.buy_tax ? parseFloat(liveGoData.buy_tax) * (parseFloat(liveGoData.buy_tax) < 1 ? 100 : 1) : 0;
    const sellTax = liveGoData?.sell_tax ? parseFloat(liveGoData.sell_tax) * (parseFloat(liveGoData.sell_tax) < 1 ? 100 : 1) : 0;
    const isMintable = liveGoData?.is_mintable === '1' || liveGoData?.is_mintable === true;
    const isOpenSource = liveGoData?.is_open_source === '1' || liveGoData?.is_open_source === true;

    // Verifiable citation URLs
    const citations: string[] = [];
    if (liveDexData?.url) {
      citations.push(liveDexData.url);
    } else {
      citations.push(`https://dexscreener.com/search?q=${cleanAddress}`);
    }
    citations.push(`https://gopluslabs.io/token-security-detail/${cleanAddress}?chain_id=${goPlusChainId}`);
    if (chain.toLowerCase() === 'ethereum' || goPlusChainId === '1') {
      citations.push(`https://etherscan.io/token/${cleanAddress}`);
    } else if (goPlusChainId === '56') {
      citations.push(`https://bscscan.com/token/${cleanAddress}`);
    } else if (goPlusChainId === '8453') {
      citations.push(`https://basescan.org/token/${cleanAddress}`);
    }

    // Determine Grounding Confidence
    const hasOnChainMetrics = priceUsd > 0 && liquidityUsd > 0;
    const hasSecurityData = liveGoData !== null;
    const confidenceBadge = (hasOnChainMetrics && hasSecurityData) ? 'RPC-LIVE' : hasOnChainMetrics ? 'AI-GROUNDED' : 'AI-DRAFT';

    const groundedContext = {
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
        dexId: liveDexData?.dexId || 'uniswap'
      },
      securityAudit: {
        isHoneypot,
        buyTax,
        sellTax,
        isMintable,
        isOpenSource,
        passed: !isHoneypot && buyTax <= 10 && sellTax <= 10
      },
      sourceLinks: citations,
      groundedAt: new Date().toISOString()
    };

    return new Response(JSON.stringify(groundedContext), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=60, stale-while-revalidate=30',
        'X-MCP-Grounded': 'true'
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({
      error: 'MCP_GROUNDING_FAILED',
      message: err?.message || 'Grounding aggregation failed'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
