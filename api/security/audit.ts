// api/security/audit.ts
// Production-grade Vercel Edge Function for GoPlus Security Token Auditing
import { GoPlusTokenSecuritySchema, normalizeGoPlusFlag, normalizeGoPlusTax } from '../../src/types/securitySchemas';

export const config = {
  runtime: 'edge',
};

// Chain name to GoPlus chain ID mapping
const CHAIN_MAP: Record<string, string> = {
  '1': '1',
  'ethereum': '1',
  'eth': '1',
  '56': '56',
  'bsc': '56',
  'binance': '56',
  '8453': '8453',
  'base': '8453',
  '42161': '42161',
  'arbitrum': '42161',
  '137': '137',
  'polygon': '137',
  '10': '10',
  'optimism': '10',
  'solana': 'solana',
  'sol': 'solana'
};

function isAddressValid(address: string, chain: string): boolean {
  if (chain === 'solana') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  }
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

export default async function handler(req: Request): Promise<Response> {
  // Only allow GET and POST
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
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
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  if (!address || typeof address !== 'string') {
    return new Response(JSON.stringify({ error: 'MISSING_CONTRACT_ADDRESS' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const cleanAddress = address.trim().toLowerCase();
  const normalizedChain = (chain || '1').toLowerCase();
  const goPlusChainId = CHAIN_MAP[normalizedChain] || '1';

  if (!isAddressValid(cleanAddress, goPlusChainId)) {
    return new Response(JSON.stringify({ error: 'INVALID_ADDRESS_FORMAT' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // GoPlus Security API endpoint
  const targetUrl = goPlusChainId === 'solana'
    ? `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${cleanAddress}`
    : `https://api.gopluslabs.io/api/v1/token_security/${goPlusChainId}?contract_addresses=${cleanAddress}`;

  try {
    // Upstream fetch with exponential backoff on 429
    let goplusRes: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      goplusRes = await fetch(targetUrl, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'GoldenGermHunter-Edge/3.2'
        }
      });
      if (goplusRes.status !== 429 && goplusRes.status < 500) {
        break;
      }
      // Wait before retry
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }

    if (!goplusRes || !goplusRes.ok) {
      return new Response(JSON.stringify({
        error: 'UPSTREAM_GOPLUS_ERROR',
        status: goplusRes?.status || 502
      }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const rawData = await goplusRes.json();
    const parsed = GoPlusTokenSecuritySchema.safeParse(rawData);

    if (!parsed.success) {
      return new Response(JSON.stringify({
        error: 'SCHEMA_VALIDATION_FAILED',
        details: parsed.error.issues
      }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const tokenData = parsed.data.result?.[cleanAddress] || parsed.data.result?.[address] || {};

    const isHoneypot = normalizeGoPlusFlag(tokenData.is_honeypot);
    const buyTax = normalizeGoPlusTax(tokenData.buy_tax);
    const sellTax = normalizeGoPlusTax(tokenData.sell_tax);
    const isMintable = normalizeGoPlusFlag(tokenData.is_mintable);
    const isOpenSource = normalizeGoPlusFlag(tokenData.is_open_source);
    const isProxy = normalizeGoPlusFlag(tokenData.is_proxy);
    const cannotSellAll = normalizeGoPlusFlag(tokenData.cannot_sell_all);
    const slippageModifiable = normalizeGoPlusFlag(tokenData.slippage_modifiable);
    const isBlacklisted = normalizeGoPlusFlag(tokenData.is_blacklisted);
    const ownerAddress = tokenData.owner_address || '';
    const isRenounced = !ownerAddress || ownerAddress === '0x0000000000000000000000000000000000000000';

    // Findings and Deductions
    const findings: string[] = [];
    let score = 100;

    if (isHoneypot) {
      score -= 80;
      findings.push('CRITICAL: Confirmed honeypot detected by GoPlus.');
    }
    if (buyTax > 10) {
      score -= 25;
      findings.push(`HIGH TAX: Buy tax is excessive at ${buyTax.toFixed(1)}%.`);
    } else if (buyTax > 5) {
      score -= 10;
      findings.push(`MODERATE TAX: Buy tax is ${buyTax.toFixed(1)}%.`);
    }
    if (sellTax > 10) {
      score -= 25;
      findings.push(`HIGH TAX: Sell tax is excessive at ${sellTax.toFixed(1)}%.`);
    } else if (sellTax > 5) {
      score -= 10;
      findings.push(`MODERATE TAX: Sell tax is ${sellTax.toFixed(1)}%.`);
    }
    if (isMintable) {
      score -= 20;
      findings.push('INFLATION RISK: Contract possesses unverified minting capabilities.');
    }
    if (cannotSellAll) {
      score -= 30;
      findings.push('SELL RESTRICTION: Wallet holding balance cannot sell 100% of tokens.');
    }
    if (slippageModifiable) {
      score -= 15;
      findings.push('HONEYPOT VECTOR: Contract owner can modify slippage/taxes dynamically.');
    }
    if (!isOpenSource) {
      score -= 25;
      findings.push('UNVERIFIED CODE: Smart contract source code is not verified on block explorer.');
    }
    if (!isRenounced) {
      score -= 10;
      findings.push(`ACTIVE ADMIN: Contract ownership not renounced (Owner: ${ownerAddress.slice(0, 8)}...).`);
    }

    const finalScore = Math.max(0, Math.min(100, score));
    const passed = finalScore >= 70 && !isHoneypot && buyTax <= 10 && sellTax <= 10 && !cannotSellAll;

    const riskBadge = finalScore >= 80 ? 'GREEN_VERIFIED' : finalScore >= 50 ? 'YELLOW_CENTRALIZED' : 'RED_HIGH_RISK';
    const badgeLabel = finalScore >= 80 ? 'CLEAN AUDIT' : finalScore >= 50 ? 'CAUTION' : 'HIGH RISK / RUG';

    const report = {
      contractAddress: cleanAddress,
      chain: normalizedChain,
      chainId: goPlusChainId,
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
      provenance: 'GOPLUS_RPC_EDGE_GROUNDED'
    };

    return new Response(JSON.stringify(report), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=300, stale-while-revalidate=60',
        'X-Audit-Provenance': 'GoPlus-Security-Live'
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({
      error: 'EDGE_EXECUTION_FAILURE',
      message: err?.message || 'Unknown network error'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
