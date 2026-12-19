// src/server/liveScanWorker.ts
// Real-time multi-source ingestion worker, deterministic quantitative scorer,
// strictly grounded Gemini narrative synthesizer, and deduplicated Telegram Bot dispatcher.

import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import {
  AlertChannel,
  AlertDelivery,
  AlertTier,
  DEFAULT_SCAN_CONFIG,
  FieldProvenance,
  GermSnapshot,
  RawTokenCandidate,
  ScanConfig,
  ScanRun,
  SourceHealthEntry,
} from '../engine/scanTypes';
import {
  evaluateAndScoreUniverse,
  resolveBitgetListing,
  isRunStale,
  normalizeTaxToPercent,
} from '../engine/quantEngine';
import {
  applyCompositeRanking,
  buildAlertDedupKey,
  buildGroundedPromptPayload,
  validateGroundedNarrative,
} from '../engine/groundedNarrative';
import {
  fetchLiveHourlyCandlesWaterfall,
  fetchMacroRegimeSnapshot,
} from './finnhubService';
import {
  fetchGoPlusTokenSecurityBatch,
  GoPlusAuditResult,
} from './goPlusService';

const CHAIN_MAP: Record<string, { label: string; goplusId: string; cgPlatform?: string }> = {
  base: { label: 'Base', goplusId: '8453', cgPlatform: 'base' },
  solana: { label: 'Solana', goplusId: 'solana', cgPlatform: 'solana' },
  arbitrum: { label: 'Arbitrum', goplusId: '42161', cgPlatform: 'arbitrum-one' },
  ethereum: { label: 'Ethereum', goplusId: '1', cgPlatform: 'ethereum' },
};

const STABLE_OR_WRAPPED_SYMBOLS = new Set([
  'USDC',
  'USDT',
  'DAI',
  'USDE',
  'FDUSD',
  'PYUSD',
  'WETH',
  'ETH',
  'WBTC',
  'CBBTC',
  'WSOL',
  'SOL',
  'STETH',
  'WSTETH',
  'RETH',
  'CBETH',
  'USDBC',
  'USDCE',
]);

interface FetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  latencyMs: number;
  error?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithBackoff<T>(
  url: string,
  options: { timeoutMs?: number; maxRetries?: number; headers?: Record<string, string> } = {}
): Promise<FetchResult<T>> {
  const timeoutMs = options.timeoutMs ?? 6500;
  const maxRetries = options.maxRetries ?? 2;
  const started = Date.now();
  let lastStatus = 0;
  let lastError = 'Unknown network error';

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GoldenGermHunter-QuantEngine/3.2',
          ...(options.headers || {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      lastStatus = res.status;

      if (res.ok) {
        const data = (await res.json()) as T;
        return { ok: true, status: res.status, data, latencyMs: Date.now() - started };
      }

      // Retry transient 429/5xx with exponential backoff + jitter
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        const jitter = Math.floor(Math.random() * 250);
        await sleep(450 * Math.pow(2, attempt) + jitter);
        continue;
      }

      lastError = `HTTP ${res.status}`;
      return { ok: false, status: res.status, data: null, latencyMs: Date.now() - started, error: lastError };
    } catch (err: any) {
      lastError = err?.name === 'TimeoutError' ? 'Request timed out' : String(err?.message || err);
      if (attempt < maxRetries) {
        const jitter = Math.floor(Math.random() * 250);
        await sleep(350 * Math.pow(2, attempt) + jitter);
        continue;
      }
    }
  }

  return { ok: false, status: lastStatus, data: null, latencyMs: Date.now() - started, error: lastError };
}

/**
 * Concurrency-limited async mapper to protect external APIs from burst throttling.
 */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export interface WatchlistSeed {
  chain: string;
  contractAddress: string;
}

interface DiscoveredAddress {
  chainKey: string;
  contractAddress: string;
  origin: RawTokenCandidate['discoveryOrigin'];
}

/**
 * Step 1: Live multi-chain discovery from DexScreener boosted/profile feeds + active pair search + user watchlist.
 * Zero permanently pinned hardcoded #1 tokens.
 */
async function discoverLiveUniverse(
  watchlist: WatchlistSeed[],
  sourceHealth: Record<string, SourceHealthEntry>
): Promise<DiscoveredAddress[]> {
  const discovered = new Map<string, DiscoveredAddress>();
  const addAddress = (
    chainRaw: string,
    addressRaw: string,
    origin: RawTokenCandidate['discoveryOrigin']
  ) => {
    const chainKey = chainRaw.toLowerCase().trim();
    if (!CHAIN_MAP[chainKey]) return;
    const addr = addressRaw.trim();
    if (!addr || addr.length < 20) return;
    const key = `${chainKey}_${addr.toLowerCase()}`;
    if (!discovered.has(key)) {
      discovered.set(key, { chainKey, contractAddress: addr, origin });
    }
  };

  // Merge user-tracked watchlist addresses first so tracked tokens are always evaluated live
  for (const w of watchlist) {
    if (w?.chain && w?.contractAddress) {
      addAddress(w.chain, w.contractAddress, 'WATCHLIST');
    }
  }

  // Parallel live discovery calls: GeckoTerminal multi-chain trending pools + DexScreener boosts & profiles
  const geckoNetworks: Array<{ geckoNet: string; chainKey: string }> = [
    { geckoNet: 'base', chainKey: 'base' },
    { geckoNet: 'solana', chainKey: 'solana' },
    { geckoNet: 'arbitrum', chainKey: 'arbitrum' },
    { geckoNet: 'eth', chainKey: 'ethereum' },
  ];

  const [boostsRes, profilesRes, ...geckoResults] = await Promise.all([
    fetchJsonWithBackoff<any[]>('https://api.dexscreener.com/token-boosts/top/v1', { timeoutMs: 6000 }),
    fetchJsonWithBackoff<any[]>('https://api.dexscreener.com/token-profiles/latest/v1', { timeoutMs: 6000 }),
    ...geckoNetworks.map(({ geckoNet }) =>
      fetchJsonWithBackoff<{ data?: any[] }>(
        `https://api.geckoterminal.com/api/v2/networks/${geckoNet}/trending_pools?page=1`,
        { timeoutMs: 6500 }
      )
    ),
  ]);

  const nowIso = new Date().toISOString();
  const dexSuccesses = [boostsRes, profilesRes].filter((r) => r.ok).length;
  const geckoSuccesses = geckoResults.filter((r) => r.ok).length;
  const totalFeeds = 2 + geckoNetworks.length;
  const totalSuccesses = dexSuccesses + geckoSuccesses;
  const maxLatency = Math.max(
    boostsRes.latencyMs,
    profilesRes.latencyMs,
    ...geckoResults.map((r) => r.latencyMs)
  );

  sourceHealth.dexscreener_discovery = {
    provider: 'GeckoTerminal + DexScreener Discovery',
    status: totalSuccesses >= 3 ? 'OK' : totalSuccesses > 0 ? 'DEGRADED' : 'FAILED',
    latencyMs: maxLatency,
    checkedAt: nowIso,
    httpStatus: geckoResults[0]?.status || boostsRes.status || null,
    errorCount: totalFeeds - totalSuccesses,
    message: `${totalSuccesses}/${totalFeeds} live multi-chain feeds responded`,
  };

  // Prioritize live trending multi-chain pools with real liquidity depth from GeckoTerminal
  geckoResults.forEach((res, idx) => {
    const chainKey = geckoNetworks[idx].chainKey;
    if (!res.ok || !Array.isArray(res.data?.data)) return;
    for (const pool of res.data.data) {
      const reserveUsd = Number(pool?.attributes?.reserve_in_usd || 0);
      const baseTokenIdRaw = String(pool?.relationships?.base_token?.data?.id || '');
      const sepIdx = baseTokenIdRaw.indexOf('_');
      const addr = sepIdx >= 0 ? baseTokenIdRaw.slice(sepIdx + 1) : '';
      const poolName = String(pool?.attributes?.name || '');
      const baseSym = poolName.split('/')[0]?.trim().toUpperCase() || '';
      if (addr && reserveUsd >= 150_000 && !STABLE_OR_WRAPPED_SYMBOLS.has(baseSym)) {
        addAddress(chainKey, addr, 'DEXSCREENER_SEARCH');
      }
    }
  });

  // Include DexScreener live boosts & latest profiles (capped so micro-caps don't crowd out liquid mid-caps)
  if (boostsRes.ok && Array.isArray(boostsRes.data)) {
    for (const item of boostsRes.data.slice(0, 10)) {
      if (item?.chainId && item?.tokenAddress) {
        addAddress(String(item.chainId), String(item.tokenAddress), 'DEXSCREENER_BOOST');
      }
    }
  }

  if (profilesRes.ok && Array.isArray(profilesRes.data)) {
    for (const item of profilesRes.data.slice(0, 10)) {
      if (item?.chainId && item?.tokenAddress) {
        addAddress(String(item.chainId), String(item.tokenAddress), 'DEXSCREENER_PROFILE');
      }
    }
  }

  return Array.from(discovered.values()).slice(0, 56);
}

/**
 * Step 2: Hydrate live market/pair telemetry from DexScreener batched token endpoint,
 * cross-check secondary spot price against Bitget Spot V2 public tickers, and verify EVM contract safety via GoPlus.
 */
async function hydrateCandidates(
  addresses: DiscoveredAddress[],
  config: ScanConfig,
  sourceHealth: Record<string, SourceHealthEntry>
): Promise<{ candidates: RawTokenCandidate[]; bitgetTickerRows: any[] }> {
  // Group addresses by chain for DexScreener /tokens/v1/{chainId}/{comma_separated}
  const byChain = new Map<string, DiscoveredAddress[]>();
  for (const item of addresses) {
    const list = byChain.get(item.chainKey) || [];
    list.push(item);
    byChain.set(item.chainKey, list);
  }

  const originLookup = new Map<string, RawTokenCandidate['discoveryOrigin']>();
  for (const a of addresses) {
    originLookup.set(`${a.chainKey}_${a.contractAddress.toLowerCase()}`, a.origin);
  }

  // Fetch Bitget Spot V2 public tickers in one fast bulk call for cross-source price verification
  const bitgetTickersPromise = fetchJsonWithBackoff<{ code?: string; data?: any[] }>(
    'https://api.bitget.com/api/v2/spot/market/tickers',
    { timeoutMs: 5500, maxRetries: 1 }
  );

  // Batch fetch DexScreener token pairs per chain (max 25 addresses per call)
  const dexBatches: Array<{ chainKey: string; batch: DiscoveredAddress[] }> = [];
  for (const [chainKey, list] of byChain.entries()) {
    for (let i = 0; i < list.length; i += 25) {
      dexBatches.push({ chainKey, batch: list.slice(i, i + 25) });
    }
  }

  const dexResults = await mapWithConcurrency(dexBatches, 4, async ({ chainKey, batch }) => {
    const joined = batch.map((b) => encodeURIComponent(b.contractAddress)).join(',');
    const url = `https://api.dexscreener.com/tokens/v1/${encodeURIComponent(chainKey)}/${joined}`;
    const res = await fetchJsonWithBackoff<any[]>(url, { timeoutMs: 6500, maxRetries: 1 });
    return { chainKey, res };
  });

  const bitgetRes = await bitgetTickersPromise;
  const nowIso = new Date().toISOString();

  // Build Bitget Spot USDT price map
  const bitgetPriceBySymbol = new Map<string, number>();
  if (bitgetRes.ok && Array.isArray(bitgetRes.data?.data)) {
    for (const row of bitgetRes.data.data) {
      const sym = String(row?.symbol || '').toUpperCase();
      if (sym.endsWith('USDT')) {
        const base = sym.slice(0, -4);
        const lastPr = parseFloat(String(row?.lastPr || '0'));
        if (base && Number.isFinite(lastPr) && lastPr > 0) {
          bitgetPriceBySymbol.set(base, lastPr);
        }
      }
    }
  }

  sourceHealth.bitget_spot_crosscheck = {
    provider: 'Bitget Spot V2 Tickers',
    status: bitgetRes.ok ? 'OK' : 'DEGRADED',
    latencyMs: bitgetRes.latencyMs,
    checkedAt: nowIso,
    httpStatus: bitgetRes.status || null,
    errorCount: bitgetRes.ok ? 0 : 1,
    message: bitgetRes.ok ? `${bitgetPriceBySymbol.size} USDT spot pairs indexed` : bitgetRes.error,
  };

  // Deduplicate best liquid pair per token
  const bestPairByToken = new Map<string, { pair: any; httpStatus: number }>();
  let dexHydrateErrors = 0;
  let maxHydrateLatency = 0;

  for (const { res } of dexResults) {
    maxHydrateLatency = Math.max(maxHydrateLatency, res.latencyMs);
    if (!res.ok || !Array.isArray(res.data)) {
      dexHydrateErrors += 1;
      continue;
    }
    for (const pair of res.data) {
      const chainKey = String(pair?.chainId || '').toLowerCase();
      const baseAddr = String(pair?.baseToken?.address || '');
      const baseSym = String(pair?.baseToken?.symbol || '').toUpperCase();
      if (!CHAIN_MAP[chainKey] || !baseAddr || STABLE_OR_WRAPPED_SYMBOLS.has(baseSym)) continue;

      const tokenId = `${chainKey}_${baseAddr.toLowerCase()}`;
      const liqUsd = Number(pair?.liquidity?.usd || 0);
      const existing = bestPairByToken.get(tokenId);
      if (!existing || liqUsd > Number(existing.pair?.liquidity?.usd || 0)) {
        bestPairByToken.set(tokenId, { pair, httpStatus: res.status });
      }
    }
  }

  sourceHealth.dexscreener_quotes = {
    provider: 'DexScreener Live Quotes',
    status:
      dexHydrateErrors === 0
        ? 'OK'
        : bestPairByToken.size > 0
          ? 'DEGRADED'
          : 'FAILED',
    latencyMs: maxHydrateLatency,
    checkedAt: nowIso,
    httpStatus: 200,
    errorCount: dexHydrateErrors,
    message: `${bestPairByToken.size} live token pairs hydrated`,
  };

  // Run authenticated GoPlus Security audit on viable sub-ceiling & liquid candidates
  // (Tokens already outside price/liquidity/mcap bounds stay fail-closed UNVERIFIED so GoPlus quota is reserved for real sniper candidates)
  const goPlusRiskMap = new Map<string, GoPlusAuditResult>();
  const addrsByChain = new Map<string, string[]>();

  for (const [, { pair }] of bestPairByToken.entries()) {
    const chainKey = String(pair?.chainId || '').toLowerCase();
    const goplusId = CHAIN_MAP[chainKey]?.goplusId;
    const rawAddr = String(pair?.baseToken?.address || '').trim();
    const priceUsd = parseFloat(String(pair?.priceUsd || '0'));
    const liqUsd = Number(pair?.liquidity?.usd || 0);
    const mcapUsd = Number(pair?.marketCap || pair?.fdv || 0);
    if (!goplusId || !rawAddr) continue;
    // Only spend GoPlus API quota on contracts that can plausibly pass price/liquidity/mcap bounds
    if (!Number.isFinite(priceUsd) || priceUsd <= 0 || priceUsd > config.maxPriceUsd * 1.25) continue;
    if (liqUsd < config.minLiquidityUsd * 0.5) continue;
    if (mcapUsd > config.maxMarketCapUsd * 1.5) continue;

    const arr = addrsByChain.get(goplusId) || [];
    if (!arr.includes(rawAddr)) {
      arr.push(rawAddr);
      addrsByChain.set(goplusId, arr);
    }
  }

  let goPlusErrors = 0;
  let goPlusLatency = 0;
  let goPlusVerifiedCount = 0;
  const goPlusAuthState: { mode: GoPlusAuditResult['authMode'] } = {
    mode: 'PUBLIC_UNAUTHENTICATED',
  };
  const goPlusTasks = Array.from(addrsByChain.entries());

  await mapWithConcurrency(goPlusTasks, 2, async ([goplusId, addrs]) => {
    const started = Date.now();
    const batch = await fetchGoPlusTokenSecurityBatch(goplusId, addrs);
    goPlusLatency = Math.max(goPlusLatency, Date.now() - started);
    goPlusErrors += batch.errorCount;
    if (batch.authMode === 'BEARER_TOKEN') {
      goPlusAuthState.mode = 'BEARER_TOKEN';
    }
    for (const [lookupLower, audit] of batch.results.entries()) {
      goPlusRiskMap.set(`${goplusId}_${lookupLower}`, audit);
      if (audit.auditStatus === 'VERIFIED') goPlusVerifiedCount += 1;
    }
  });

  sourceHealth.goplus_security = {
    provider: 'GoPlus Contract Security',
    status:
      goPlusTasks.length === 0
        ? 'OK'
        : goPlusErrors === 0
          ? 'OK'
          : goPlusVerifiedCount > 0
            ? 'DEGRADED'
            : 'FAILED',
    latencyMs: goPlusLatency,
    checkedAt: nowIso,
    httpStatus: goPlusVerifiedCount > 0 ? 200 : goPlusErrors > 0 ? 502 : null,
    errorCount: goPlusErrors,
    message: `${goPlusVerifiedCount} contracts verified (${goPlusAuthState.mode === 'BEARER_TOKEN' ? 'API Key+Secret Key Bearer' : 'Public Tier'}) · Fail-Closed`,
  };

  // Assemble clean RawTokenCandidate objects with strict per-field provenance
  const candidates: RawTokenCandidate[] = [];
  for (const [tokenId, { pair, httpStatus }] of bestPairByToken.entries()) {
    const chainKey = String(pair?.chainId || '').toLowerCase();
    const chainMeta = CHAIN_MAP[chainKey];
    if (!chainMeta) continue;

    const contractAddress = String(pair?.baseToken?.address || '');
    const symbol = String(pair?.baseToken?.symbol || 'UNKNOWN').trim().toUpperCase().slice(0, 16);
    const name = String(pair?.baseToken?.name || symbol).trim().slice(0, 80);
    const priceUsd = parseFloat(String(pair?.priceUsd || '0'));
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;

    const liquidityUsd = Number(pair?.liquidity?.usd || 0);
    const volume1hUsd = Number(pair?.volume?.h1 || 0);
    const volume24hUsd = Number(pair?.volume?.h24 || 0);
    const fdvUsd = Number(pair?.fdv || 0);
    const marketCapUsd = Number(pair?.marketCap || pair?.fdv || 0);
    const priceChange1hPct = Number(pair?.priceChange?.h1 || 0);
    const priceChange6hPct = Number(pair?.priceChange?.h6 || 0);
    const priceChange24hPct = Number(pair?.priceChange?.h24 || 0);
    const buys24h = typeof pair?.txns?.h24?.buys === 'number' ? pair.txns.h24.buys : null;
    const sells24h = typeof pair?.txns?.h24?.sells === 'number' ? pair.txns.h24.sells : null;

    // P0 (audit): a Bitget ticker is never matched to a DEX token by symbol alone. No verified
    // chain+contract to CEX mapping source exists yet, so no listing is claimed (fail-closed).
    const dexDecimals = Number.isInteger(pair?.baseToken?.decimals) ? Number(pair.baseToken.decimals) : null;
    const bitgetListing = resolveBitgetListing({
      chainId: String(pair?.chainId || ''),
      contractAddress,
      decimals: dexDecimals,
      cexPriceBySymbol: bitgetPriceBySymbol,
      verifiedMappings: [],
    });
    const bitgetSpotPrice = bitgetListing.secondaryPriceUsd;
    const gpKey = chainMeta.goplusId ? `${chainMeta.goplusId}_${contractAddress.toLowerCase()}` : null;
    const gp = gpKey ? goPlusRiskMap.get(gpKey) : undefined;

    const provenance: Record<string, FieldProvenance> = {
      priceUsd: { source: 'DexScreener', fetchedAt: nowIso, httpStatus, verified: true },
      liquidityUsd: { source: 'DexScreener', fetchedAt: nowIso, httpStatus, verified: true },
      volume24hUsd: { source: 'DexScreener', fetchedAt: nowIso, httpStatus, verified: true },
      marketCapUsd: {
        source: 'DexScreener',
        fetchedAt: nowIso,
        httpStatus,
        verified: Number(pair?.marketCap || 0) > 0,
        note: Number(pair?.marketCap || 0) > 0 ? undefined : 'Estimated from FDV',
      },
    };

    if (bitgetSpotPrice !== null) {
      provenance.secondaryPriceUsd = {
        source: 'Bitget Spot V2',
        fetchedAt: nowIso,
        httpStatus: bitgetRes.status || 200,
        verified: true,
      };
    }

    if (gp && gp.auditStatus === 'VERIFIED') {
      provenance.securityRiskScore = {
        source: gp.authMode === 'BEARER_TOKEN' ? 'GoPlus Security (Authenticated)' : 'GoPlus Security',
        fetchedAt: gp.auditedAt,
        httpStatus: gp.httpStatus,
        verified: true,
      };
      if (gp.top10HolderPct !== null) {
        provenance.holderConcentrationPct = {
          source: 'GoPlus Holders',
          fetchedAt: gp.auditedAt,
          httpStatus: gp.httpStatus,
          verified: true,
        };
      }
    } else {
      provenance.securityRiskScore = {
        source: gp?.errorMessage || 'GoPlus Unverified / Failed (Fail-Closed)',
        fetchedAt: nowIso,
        httpStatus: gp?.httpStatus || 0,
        verified: false,
      };
    }

    candidates.push({
      tokenId,
      symbol,
      name,
      chain: chainMeta.label,
      contractAddress,
      pairAddress: String(pair?.pairAddress || ''),
      quoteSymbol: String(pair?.quoteToken?.symbol || 'USDC').toUpperCase(),
      dexId: String(pair?.dexId || 'dex'),
      pairUrl: typeof pair?.url === 'string' ? pair.url : undefined,
      fetchedAt: nowIso,
      priceUsd,
      secondaryPriceUsd: bitgetSpotPrice,
      secondaryPriceSource: bitgetSpotPrice !== null ? 'Bitget Spot V2' : null,
      priceChange1hPct: Number.isFinite(priceChange1hPct) ? priceChange1hPct : 0,
      priceChange6hPct: Number.isFinite(priceChange6hPct) ? priceChange6hPct : null,
      priceChange24hPct: Number.isFinite(priceChange24hPct) ? priceChange24hPct : 0,
      priceChange7dPct: null,
      volume1hUsd: Number.isFinite(volume1hUsd) && volume1hUsd > 0 ? volume1hUsd : null,
      volume24hUsd: Number.isFinite(volume24hUsd) ? volume24hUsd : 0,
      liquidityUsd: Number.isFinite(liquidityUsd) ? liquidityUsd : 0,
      marketCapUsd: Number.isFinite(marketCapUsd) ? marketCapUsd : 0,
      fdvUsd: Number.isFinite(fdvUsd) ? fdvUsd : marketCapUsd,
      buys24h,
      sells24h,
      holderConcentrationPct: gp?.top10HolderPct ?? null,
      unlockRiskScore: null, // Explicitly null unless an authoritative unlock feed is ingested
      securityRiskScore: gp ? gp.securityRiskScore : 100,
      securityAuditStatus: gp ? gp.auditStatus : 'UNVERIFIED',
      isHoneypot: gp ? gp.isHoneypot : null,
      buyTaxPct: gp ? gp.buyTaxPct : null,
      sellTaxPct: gp ? gp.sellTaxPct : null,
      verifiedExchangeListings: bitgetSpotPrice !== null ? ['Bitget'] : [],
      provenance,
      discoveryOrigin: originLookup.get(tokenId) || 'DEXSCREENER_SEARCH',
    });
  }

  // Hydrate live 1h OHLCV candles for top liquid sub-ceiling candidates so log-return σ & OLS regression run on real bars
  const candleStarted = Date.now();
  const candleTargets = candidates
    .filter(
      (c) =>
        c.priceUsd > 0 &&
        c.priceUsd <= config.maxPriceUsd * 1.25 &&
        c.liquidityUsd >= config.minLiquidityUsd * 0.6
    )
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
    .slice(0, 14);

  let verifiedCandleCount = 0;
  await mapWithConcurrency(candleTargets, 4, async (cand) => {
    const series = await fetchLiveHourlyCandlesWaterfall({
      symbol: cand.symbol,
      chainKey: cand.chain.toLowerCase(),
      pairAddress: cand.pairAddress,
      hasBitgetSpot: cand.verifiedExchangeListings?.includes('Bitget') ?? false,
    });
    if (series.verified && series.closes.length >= 6) {
      cand.candleCloses = series.closes;
      cand.candleLows = series.lows;
      cand.candleHighs = series.highs;
      cand.candleVolumes = series.volumes;
      cand.candleSource = series.source;
      cand.provenance.candles1h = {
        source: series.source,
        fetchedAt: nowIso,
        httpStatus: 200,
        verified: true,
        note: `${series.closes.length} hourly bars`,
      };
      verifiedCandleCount += 1;
    }
  });

  sourceHealth.ohlcv_candles = {
    provider: '1h OHLCV Candle Waterfall (Finnhub/Bitget/Gecko)',
    status:
      candleTargets.length === 0
        ? 'OK'
        : verifiedCandleCount > 0
          ? 'OK'
          : 'DEGRADED',
    latencyMs: Date.now() - candleStarted,
    checkedAt: new Date().toISOString(),
    httpStatus: verifiedCandleCount > 0 ? 200 : null,
    errorCount: Math.max(0, candleTargets.length - verifiedCandleCount),
    message: `${verifiedCandleCount}/${candleTargets.length} sub-$${config.maxPriceUsd.toFixed(2)} candidates hydrated with live 1h bars`,
  };

  return {
    candidates,
    bitgetTickerRows: Array.isArray(bitgetRes.data?.data) ? bitgetRes.data.data : [],
  };
}

const NARRATIVE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    narrativeThesis: { type: Type.STRING },
    verifiedCatalysts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          claim: { type: Type.STRING },
          source: { type: Type.STRING },
          timeframe: { type: Type.STRING },
        },
        required: ['claim', 'source', 'timeframe'],
      },
    },
    riskFactors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          risk: { type: Type.STRING },
          severity: { type: Type.STRING },
        },
        required: ['risk', 'severity'],
      },
    },
    qualScore: { type: Type.NUMBER },
    telegramSummary: { type: Type.STRING },
  },
  required: ['narrativeThesis', 'verifiedCatalysts', 'riskFactors', 'qualScore', 'telegramSummary'],
};

/**
 * Step 3: Grounded Gemini Narrative Layer (server-side only via @google/genai).
 * Receives ONLY the verified snapshot JSON, outputs strict JSON schema, and passes every string
 * through the deterministic anti-hallucination validator.
 */
async function synthesizeGroundedNarratives(
  snapshots: GermSnapshot[],
  sourceHealth: Record<string, SourceHealthEntry>
): Promise<GermSnapshot[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  const nowIso = new Date().toISOString();

  if (!apiKey) {
    sourceHealth.gemini_grounding = {
      provider: 'Gemini Grounded Narrative',
      status: 'DEGRADED',
      latencyMs: 0,
      checkedAt: nowIso,
      httpStatus: null,
      errorCount: 0,
      message: 'GEMINI_API_KEY unavailable; deterministic verified narrative active',
    };
    return snapshots;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // Select top 4 QUALIFIED (or top 2 WATCH if none qualified) for Gemini synthesis
  const candidatesToSynthesize = snapshots
    .filter((s) => s.status === 'QUALIFIED')
    .sort((a, b) => b.quantScore - a.quantScore || b.liquidityUsd - a.liquidityUsd)
    .slice(0, 4);

  if (candidatesToSynthesize.length === 0) {
    candidatesToSynthesize.push(
      ...snapshots
        .filter((s) => s.status === 'WATCH')
        .sort((a, b) => b.quantScore - a.quantScore)
        .slice(0, 2)
    );
  }

  const targetIds = new Set(candidatesToSynthesize.map((s) => s.id));
  const started = Date.now();
  let successCount = 0;
  let errorCount = 0;

  const updatedMap = new Map<string, GermSnapshot>();

  await mapWithConcurrency(candidatesToSynthesize, 2, async (snapshot) => {
    const promptPayload = buildGroundedPromptPayload(snapshot);
    const systemInstruction = [
      'You are a strict quantitative crypto research synthesizer.',
      'RULES (ZERO TOLERANCE FOR HALLUCINATION):',
      '1. Use ONLY numbers, tickers, pairs, exchanges, and facts present in the provided JSON snapshot.',
      '2. NEVER invent calendar dates, future launch events, VC backers, audit firms, whale wallet counts, or CEX listings not explicitly listed in verifiedExchangeListings or verifiedCatalystsInFeed.',
      '3. If verifiedCatalystsInFeed is empty, set verifiedCatalysts to [{"claim":"Unverified / Not in feed","source":"Snapshot telemetry","timeframe":"N/A"}].',
      '4. In telegramSummary, use ONLY the exact priceFormatted, stopLossFormatted, targets, pairLabel, contractAddress, and fetchedAtUtc from the JSON.',
      '5. Never mention any other token ticker besides the snapshot symbol and quoteSymbol.',
      '6. Assign qualScore (0-100) strictly based on data completeness, multi-source verification, securityRiskScore, and absence of antiFloodFlags.',
    ].join('\n');

    const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let synthesized = false;

    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: `Synthesize a strictly grounded qualitative thesis and concise 5-bullet Telegram TLDR from this verified snapshot JSON:\n${JSON.stringify(promptPayload)}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: NARRATIVE_RESPONSE_SCHEMA,
            temperature: 0.15,
          },
        });

        const text = response.text;
        if (!text) continue;
        const parsed = JSON.parse(text);
        const validated = validateGroundedNarrative(parsed, snapshot, model, activeConfig);
        updatedMap.set(snapshot.id, {
          ...snapshot,
          qualScore: validated.narrative.qualScore,
          groundedNarrative: validated.narrative,
        });
        successCount += 1;
        synthesized = true;
        break;
      } catch {
        // Fallback to next model or deterministic verified baseline
      }
    }

    if (!synthesized) {
      errorCount += 1;
    }
  });

  sourceHealth.gemini_grounding = {
    provider: 'Gemini Grounded Narrative',
    status: errorCount === 0 ? 'OK' : successCount > 0 ? 'DEGRADED' : 'FAILED',
    latencyMs: Date.now() - started,
    checkedAt: new Date().toISOString(),
    httpStatus: successCount > 0 ? 200 : null,
    errorCount,
    message:
      candidatesToSynthesize.length === 0
        ? 'No qualified/watch candidates required synthesis'
        : `${successCount}/${candidatesToSynthesize.length} snapshots synthesized & verified`,
  };

  return snapshots.map((s) => (targetIds.has(s.id) && updatedMap.has(s.id) ? updatedMap.get(s.id)! : s));
}

// ============================================================================
// Server State, Scheduled Worker & Deduplicated Telegram Dispatcher
// ============================================================================

let latestRun: ScanRun | null = null;
let latestSnapshots: GermSnapshot[] = [];
const recentSnapshotsById = new Map<string, GermSnapshot>();
const scanHistory: ScanRun[] = [];
const alertDeliveries: AlertDelivery[] = [];
const sentDedupKeys = new Set<string>();
let activeScanPromise: Promise<{ run: ScanRun; snapshots: GermSnapshot[] }> | null = null;
let activeConfig: ScanConfig = { ...DEFAULT_SCAN_CONFIG };
let schedulerHandle: ReturnType<typeof setInterval> | null = null;

export function getActiveScanConfig(): ScanConfig {
  return { ...activeConfig };
}

export function getLatestScanState() {
  const nowMs = Date.now();
  const stale = isRunStale(latestRun, nowMs);
  const expiresAtMs = latestRun ? Date.parse(latestRun.expiresAt) : 0;
  const remainingSeconds = latestRun ? Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000)) : 0;

  return {
    run: latestRun,
    snapshots: latestSnapshots,
    isStale: stale,
    remainingSeconds,
    config: { ...activeConfig },
    deliveries: alertDeliveries.slice(0, 30),
  };
}

export function getScanHistory(limitCount = 15): ScanRun[] {
  return scanHistory.slice(0, limitCount);
}

export function getAlertDeliveries(limitCount = 30): AlertDelivery[] {
  return alertDeliveries.slice(0, limitCount);
}

export function findSnapshotByRunAndToken(runId?: string, tokenId?: string): GermSnapshot | null {
  if (!tokenId) return null;
  if (runId) {
    const exactId = `${runId}_${tokenId}`;
    const exact = latestSnapshots.find((s) => s.id === exactId) || recentSnapshotsById.get(exactId);
    if (exact) return exact;
  }
  return latestSnapshots.find((s) => s.tokenId === tokenId) || null;
}

export async function runLiveScan(options: {
  trigger: 'SCHEDULED' | 'MANUAL';
  configOverrides?: Partial<ScanConfig>;
  watchlist?: WatchlistSeed[];
}): Promise<{ run: ScanRun; snapshots: GermSnapshot[] }> {
  if (activeScanPromise) {
    return activeScanPromise;
  }

  const mergedConfig: ScanConfig = {
    ...activeConfig,
    ...(options.configOverrides || {}),
  };
  // Normalize quant/qual weights safely
  if (
    typeof mergedConfig.quantWeight === 'number' &&
    typeof mergedConfig.qualWeight === 'number' &&
    mergedConfig.quantWeight + mergedConfig.qualWeight > 0
  ) {
    activeConfig = mergedConfig;
  }

  activeScanPromise = (async () => {
    const startedMs = Date.now();
    const startedAt = new Date(startedMs).toISOString();
    const runId = `run_${startedMs}_${crypto.randomBytes(3).toString('hex')}`;
    const sourceHealth: Record<string, SourceHealthEntry> = {};

    try {
      const discovered = await discoverLiveUniverse(options.watchlist || [], sourceHealth);
      const { candidates, bitgetTickerRows } = await hydrateCandidates(
        discovered,
        mergedConfig,
        sourceHealth
      );
      const { macro: macroRegime, health: finnhubHealth } =
        await fetchMacroRegimeSnapshot(bitgetTickerRows);
      sourceHealth.finnhub_macro = finnhubHealth;

      const nowMs = Date.now();
      const scored = evaluateAndScoreUniverse(candidates, runId, mergedConfig, nowMs);
      const synthesized = await synthesizeGroundedNarratives(scored, sourceHealth);
      const ranked = applyCompositeRanking(synthesized, mergedConfig);

      const completedMs = Date.now();
      const completedAt = new Date(completedMs).toISOString();
      const expiresAt = new Date(completedMs + mergedConfig.ttlMinutes * 60 * 1000).toISOString();

      const qualifiedCount = ranked.filter((s) => s.status === 'QUALIFIED').length;
      const watchCount = ranked.filter((s) => s.status === 'WATCH').length;
      const conflictedCount = ranked.filter((s) => s.status === 'CONFLICTED').length;
      const disqualifiedCount = ranked.filter((s) => s.status === 'DISQUALIFIED').length;

      const failedSources = Object.values(sourceHealth).filter((h) => h.status === 'FAILED').length;
      const status: ScanRun['status'] =
        candidates.length === 0
          ? 'FAILED'
          : failedSources > 0
            ? 'PARTIAL'
            : 'COMPLETED';

      const topQualified = ranked.find((s) => s.status === 'QUALIFIED') || null;

      const run: ScanRun = {
        runId,
        startedAt,
        completedAt,
        expiresAt,
        status,
        trigger: options.trigger,
        config: mergedConfig,
        sourceHealth,
        macroRegime,
        universeCount: ranked.length,
        qualifiedCount,
        watchCount,
        conflictedCount,
        disqualifiedCount,
        topSymbol: topQualified?.symbol ?? null,
        errorMessage: candidates.length === 0 ? 'No live token pairs returned from discovery feeds.' : null,
      };

      latestRun = run;
      latestSnapshots = ranked;
      for (const snap of ranked) {
        recentSnapshotsById.set(snap.id, snap);
      }
      // Prune expired snapshots from lookup cache
      const pruneNow = Date.now();
      for (const [id, snap] of recentSnapshotsById.entries()) {
        if (pruneNow > Date.parse(snap.expiresAt) + 60_000) {
          recentSnapshotsById.delete(id);
        }
      }
      scanHistory.unshift(run);
      if (scanHistory.length > 25) scanHistory.pop();

      return { run, snapshots: ranked };
    } catch (err: any) {
      const completedMs = Date.now();
      const failedRun: ScanRun = {
        runId,
        startedAt,
        completedAt: new Date(completedMs).toISOString(),
        expiresAt: new Date(completedMs + mergedConfig.ttlMinutes * 60 * 1000).toISOString(),
        status: 'FAILED',
        trigger: options.trigger,
        config: mergedConfig,
        sourceHealth,
        universeCount: 0,
        qualifiedCount: 0,
        watchCount: 0,
        conflictedCount: 0,
        disqualifiedCount: 0,
        topSymbol: null,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
      latestRun = failedRun;
      scanHistory.unshift(failedRun);
      return { run: failedRun, snapshots: latestSnapshots };
    } finally {
      activeScanPromise = null;
    }
  })();

  return activeScanPromise;
}

/**
 * Server-side Telegram Bot API dispatcher with deterministic deduplication and SHA-256 payload audit hash.
 * Secrets (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) stay strictly on the server.
 */
export async function dispatchTelegramAlert(params: {
  snapshotId?: string;
  tier?: AlertTier;
  channel?: AlertChannel;
  forceAllowDryRun?: boolean;
}): Promise<AlertDelivery> {
  const tier: AlertTier = params.tier || 'RANK_1';
  const channel: AlertChannel = params.channel || 'TELEGRAM';
  const nowIso = new Date().toISOString();

  const snapshot = params.snapshotId
    ? latestSnapshots.find((s) => s.id === params.snapshotId) ||
      recentSnapshotsById.get(params.snapshotId)
    : latestSnapshots.find((s) => s.status === 'QUALIFIED') || latestSnapshots[0];

  if (!snapshot) {
    throw new Error('NO_ACTIVE_SNAPSHOT: Run a live scan before dispatching a Telegram alert.');
  }

  if (Date.now() > Date.parse(snapshot.expiresAt)) {
    throw new Error('SNAPSHOT_STALE: Active snapshot has passed its TTL. Run a fresh scan before alerting.');
  }

  if (snapshot.status === 'CONFLICTED' || snapshot.status === 'DISQUALIFIED') {
    throw new Error(
      `SNAPSHOT_BLOCKED: Refusing to broadcast ${snapshot.status} token $${snapshot.symbol}.`
    );
  }

  const dedupKey = buildAlertDedupKey(snapshot.runId, snapshot.tokenId, tier);
  const payloadText = snapshot.groundedNarrative.telegramSummary;
  const payloadHash = crypto.createHash('sha256').update(payloadText).digest('hex');
  const alertId = `alert_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  if (sentDedupKeys.has(dedupKey)) {
    const skipped: AlertDelivery = {
      alertId,
      dedupKey,
      runId: snapshot.runId,
      tokenId: snapshot.tokenId,
      symbol: snapshot.symbol,
      tier,
      channel,
      payloadHash,
      payloadPreview: payloadText.slice(0, 260),
      deliveryStatus: 'SKIPPED_DUPLICATE',
      errorMessage: `Duplicate prevented: alert already logged for dedupKey ${dedupKey}`,
      createdAt: nowIso,
      deliveredAt: null,
    };
    alertDeliveries.unshift(skipped);
    if (alertDeliveries.length > 50) alertDeliveries.pop();
    return skipped;
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    sentDedupKeys.add(dedupKey);
    const dryRun: AlertDelivery = {
      alertId,
      dedupKey,
      runId: snapshot.runId,
      tokenId: snapshot.tokenId,
      symbol: snapshot.symbol,
      tier,
      channel,
      payloadHash,
      payloadPreview: payloadText.slice(0, 260),
      deliveryStatus: 'DRY_RUN',
      errorMessage:
        'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not configured on server; verified payload recorded in DRY_RUN mode.',
      createdAt: nowIso,
      deliveredAt: nowIso,
    };
    alertDeliveries.unshift(dryRun);
    if (alertDeliveries.length > 50) alertDeliveries.pop();
    return dryRun;
  }

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: payloadText,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(7000),
    });

    const tgJson = (await tgRes.json().catch(() => ({}))) as { ok?: boolean; description?: string };

    if (!tgRes.ok || !tgJson.ok) {
      const failed: AlertDelivery = {
        alertId,
        dedupKey,
        runId: snapshot.runId,
        tokenId: snapshot.tokenId,
        symbol: snapshot.symbol,
        tier,
        channel,
        payloadHash,
        payloadPreview: payloadText.slice(0, 260),
        deliveryStatus: 'FAILED',
        errorMessage: tgJson.description || `Telegram Bot API HTTP ${tgRes.status}`,
        createdAt: nowIso,
        deliveredAt: null,
      };
      alertDeliveries.unshift(failed);
      return failed;
    }

    sentDedupKeys.add(dedupKey);
    const sent: AlertDelivery = {
      alertId,
      dedupKey,
      runId: snapshot.runId,
      tokenId: snapshot.tokenId,
      symbol: snapshot.symbol,
      tier,
      channel,
      payloadHash,
      payloadPreview: payloadText.slice(0, 260),
      deliveryStatus: 'SENT',
      errorMessage: null,
      createdAt: nowIso,
      deliveredAt: new Date().toISOString(),
    };
    alertDeliveries.unshift(sent);
    if (alertDeliveries.length > 50) alertDeliveries.pop();
    return sent;
  } catch (err: any) {
    const failed: AlertDelivery = {
      alertId,
      dedupKey,
      runId: snapshot.runId,
      tokenId: snapshot.tokenId,
      symbol: snapshot.symbol,
      tier,
      channel,
      payloadHash,
      payloadPreview: payloadText.slice(0, 260),
      deliveryStatus: 'FAILED',
      errorMessage: err instanceof Error ? err.message : String(err),
      createdAt: nowIso,
      deliveredAt: null,
    };
    alertDeliveries.unshift(failed);
    return failed;
  }
}

export function startScheduledScanLoop() {
  if (schedulerHandle) return;
  const intervalMinutes = Math.max(
    5,
    Math.min(60, Number(process.env.SCAN_INTERVAL_MINUTES || DEFAULT_SCAN_CONFIG.ttlMinutes) || 15)
  );
  const ttlMinutes = Math.max(
    5,
    Math.min(60, Number(process.env.SCAN_TTL_MINUTES || DEFAULT_SCAN_CONFIG.ttlMinutes) || 15)
  );
  activeConfig = { ...activeConfig, ttlMinutes };

  // Kick off initial non-blocking warm scan shortly after boot only if no scan has run yet
  setTimeout(() => {
    if (!latestRun && !activeScanPromise) {
      runLiveScan({ trigger: 'SCHEDULED' }).catch((err) => {
        console.warn('[LiveScanWorker] Initial warm scan error:', err);
      });
    }
  }, 800);

  schedulerHandle = setInterval(() => {
    runLiveScan({ trigger: 'SCHEDULED' }).catch((err) => {
      console.warn('[LiveScanWorker] Scheduled scan error:', err);
    });
  }, intervalMinutes * 60 * 1000);
}
