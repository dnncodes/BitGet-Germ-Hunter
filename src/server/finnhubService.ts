// src/server/finnhubService.ts
// Server-side-only Finnhub REST API client with strict caching, rate-limit discipline,
// macro regime computation, live AI equity quotes, and multi-tier live OHLCV candle waterfall
// (Finnhub -> Bitget Spot V2 public candles -> GeckoTerminal on-chain pool OHLCV).

import type { MacroRegimeSnapshot, SourceHealthEntry } from '../engine/scanTypes';

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry<any>>();

const GECKO_NET_BY_CHAIN: Record<string, string> = {
  base: 'base',
  solana: 'solana',
  arbitrum: 'arbitrum',
  ethereum: 'eth',
};

export function isFinnhubConfigured(): boolean {
  const key = process.env.FINNHUB_API_KEY?.trim();
  return Boolean(key && key.length >= 8 && key !== 'MY_FINNHUB_API_KEY');
}

function getFinnhubKey(): string | null {
  if (!isFinnhubConfigured()) return null;
  return process.env.FINNHUB_API_KEY!.trim();
}

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
  if (responseCache.size > 300) {
    const now = Date.now();
    for (const [k, v] of responseCache.entries()) {
      if (now > v.expiresAt) responseCache.delete(k);
    }
  }
}

async function finnhubGet<T>(
  endpointPath: string,
  cacheTtlMs = 60_000
): Promise<{ ok: boolean; status: number; data: T | null; latencyMs: number; error?: string }> {
  const apiKey = getFinnhubKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 0,
      data: null,
      latencyMs: 0,
      error: 'FINNHUB_API_KEY not configured on server',
    };
  }

  const cacheKey = `fh:${endpointPath}`;
  const cached = getCached<T>(cacheKey);
  if (cached) {
    return { ok: true, status: 200, data: cached, latencyMs: 1 };
  }

  const started = Date.now();
  try {
    const res = await fetch(`${FINNHUB_BASE_URL}${endpointPath}`, {
      headers: {
        Accept: 'application/json',
        'X-Finnhub-Token': apiKey,
        'User-Agent': 'GoldenGermHunter-QuantEngine/3.3',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        latencyMs: Date.now() - started,
        error: res.status === 403 ? 'Finnhub plan restriction (HTTP 403)' : `Finnhub HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as T;
    setCached(cacheKey, json, cacheTtlMs);
    return { ok: true, status: res.status, data: json, latencyMs: Date.now() - started };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      latencyMs: Date.now() - started,
      error: err?.name === 'TimeoutError' ? 'Finnhub request timed out' : String(err?.message || err),
    };
  }
}

export interface FinnhubQuoteResult {
  symbol: string;
  price: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  open: number | null;
  prevClose: number | null;
  fetchedAt: string;
  source: string;
  verified: boolean;
}

function sanitizeEquitySymbol(raw: string): string | null {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9.\-]{1,12}$/.test(clean)) return null;
  return clean;
}

/**
 * Fetches live AI Equity quotes via server-side Finnhub /quote endpoint.
 * Never fabricates prices if FINNHUB_API_KEY is missing or an upstream quote fails.
 */
export async function fetchFinnhubEquitiesQuotes(
  symbols: string[]
): Promise<{
  finnhubConfigured: boolean;
  fetchedAt: string;
  quotes: Record<string, FinnhubQuoteResult>;
}> {
  const fetchedAt = new Date().toISOString();
  const configured = isFinnhubConfigured();
  const safeSymbols = Array.from(
    new Set(symbols.map(sanitizeEquitySymbol).filter((s): s is string => Boolean(s)))
  ).slice(0, 12);

  const quotes: Record<string, FinnhubQuoteResult> = {};

  if (!configured) {
    for (const sym of safeSymbols) {
      quotes[sym] = {
        symbol: sym,
        price: null,
        changePct: null,
        high: null,
        low: null,
        open: null,
        prevClose: null,
        fetchedAt,
        source: 'Unverified (Set FINNHUB_API_KEY on server)',
        verified: false,
      };
    }
    return { finnhubConfigured: false, fetchedAt, quotes };
  }

  await Promise.all(
    safeSymbols.map(async (sym) => {
      const res = await finnhubGet<{
        c?: number;
        dp?: number;
        h?: number;
        l?: number;
        o?: number;
        pc?: number;
      }>(`/quote?symbol=${encodeURIComponent(sym)}`, 60_000);

      if (res.ok && res.data && typeof res.data.c === 'number' && res.data.c > 0) {
        quotes[sym] = {
          symbol: sym,
          price: Number(res.data.c.toFixed(4)),
          changePct: typeof res.data.dp === 'number' && Number.isFinite(res.data.dp) ? Number(res.data.dp.toFixed(2)) : null,
          high: typeof res.data.h === 'number' && res.data.h > 0 ? Number(res.data.h.toFixed(4)) : null,
          low: typeof res.data.l === 'number' && res.data.l > 0 ? Number(res.data.l.toFixed(4)) : null,
          open: typeof res.data.o === 'number' && res.data.o > 0 ? Number(res.data.o.toFixed(4)) : null,
          prevClose: typeof res.data.pc === 'number' && res.data.pc > 0 ? Number(res.data.pc.toFixed(4)) : null,
          fetchedAt,
          source: 'Finnhub Live /quote',
          verified: true,
        };
      } else {
        quotes[sym] = {
          symbol: sym,
          price: null,
          changePct: null,
          high: null,
          low: null,
          open: null,
          prevClose: null,
          fetchedAt,
          source: res.error || 'Finnhub quote unavailable',
          verified: false,
        };
      }
    })
  );

  return { finnhubConfigured: true, fetchedAt, quotes };
}

/**
 * Fetches live macro regime telemetry (SPY, QQQ, BTC, ETH + top crypto headlines).
 * Uses Finnhub when FINNHUB_API_KEY is configured, and gracefully supplements BTC/ETH
 * from Bitget Spot V2 public tickers so regime telemetry stays strictly real & un-mocked.
 */
export async function fetchMacroRegimeSnapshot(
  bitgetTickerRows?: Array<{ symbol?: string; lastPr?: string; change24h?: string }>
): Promise<{ macro: MacroRegimeSnapshot; health: SourceHealthEntry }> {
  const nowIso = new Date().toISOString();
  const started = Date.now();
  const configured = isFinnhubConfigured();

  let spyChangePct: number | null = null;
  let qqqChangePct: number | null = null;
  let btcPriceUsd: number | null = null;
  let btcChange24hPct: number | null = null;
  let ethPriceUsd: number | null = null;
  let ethChange24hPct: number | null = null;
  let headlines: Array<{ headline: string; source: string; datetimeUtc: string; url: string }> = [];
  let finnhubCallsSucceeded = 0;
  let finnhubErrorCount = 0;
  let lastHttpStatus: number | null = null;

  if (configured) {
    const [spyRes, qqqRes, btcRes, ethRes, newsRes] = await Promise.all([
      finnhubGet<{ c?: number; dp?: number }>('/quote?symbol=SPY', 60_000),
      finnhubGet<{ c?: number; dp?: number }>('/quote?symbol=QQQ', 60_000),
      finnhubGet<{ c?: number; dp?: number }>('/quote?symbol=BINANCE:BTCUSDT', 60_000),
      finnhubGet<{ c?: number; dp?: number }>('/quote?symbol=BINANCE:ETHUSDT', 60_000),
      finnhubGet<Array<{ headline?: string; source?: string; datetime?: number; url?: string }>>(
        '/news?category=crypto',
        300_000
      ),
    ]);

    const all = [spyRes, qqqRes, btcRes, ethRes, newsRes];
    finnhubCallsSucceeded = all.filter((r) => r.ok).length;
    finnhubErrorCount = all.length - finnhubCallsSucceeded;
    lastHttpStatus = spyRes.status || btcRes.status || null;

    if (spyRes.ok && typeof spyRes.data?.dp === 'number' && Number.isFinite(spyRes.data.dp)) {
      spyChangePct = Number(spyRes.data.dp.toFixed(2));
    }
    if (qqqRes.ok && typeof qqqRes.data?.dp === 'number' && Number.isFinite(qqqRes.data.dp)) {
      qqqChangePct = Number(qqqRes.data.dp.toFixed(2));
    }
    if (btcRes.ok && typeof btcRes.data?.c === 'number' && btcRes.data.c > 0) {
      btcPriceUsd = Number(btcRes.data.c.toFixed(2));
      if (typeof btcRes.data.dp === 'number' && Number.isFinite(btcRes.data.dp)) {
        btcChange24hPct = Number(btcRes.data.dp.toFixed(2));
      }
    }
    if (ethRes.ok && typeof ethRes.data?.c === 'number' && ethRes.data.c > 0) {
      ethPriceUsd = Number(ethRes.data.c.toFixed(2));
      if (typeof ethRes.data.dp === 'number' && Number.isFinite(ethRes.data.dp)) {
        ethChange24hPct = Number(ethRes.data.dp.toFixed(2));
      }
    }
    if (newsRes.ok && Array.isArray(newsRes.data)) {
      headlines = newsRes.data
        .filter((n) => typeof n?.headline === 'string' && n.headline.trim().length > 8)
        .slice(0, 4)
        .map((n) => ({
          headline: String(n.headline).trim().slice(0, 160),
          source: String(n.source || 'Finnhub').slice(0, 48),
          datetimeUtc:
            typeof n.datetime === 'number' && n.datetime > 0
              ? new Date(n.datetime * 1000).toISOString()
              : nowIso,
          url: typeof n.url === 'string' && /^https?:\/\//i.test(n.url) ? n.url : '',
        }));
    }
  }

  // Supplement BTC/ETH live spot from Bitget Spot V2 public tickers if Finnhub was unconfigured or omitted crypto quotes
  if ((btcPriceUsd === null || ethPriceUsd === null) && Array.isArray(bitgetTickerRows)) {
    for (const row of bitgetTickerRows) {
      const sym = String(row?.symbol || '').toUpperCase();
      if (sym === 'BTCUSDT' && btcPriceUsd === null) {
        const pr = parseFloat(String(row.lastPr || '0'));
        const chg = parseFloat(String(row.change24h || '0')) * 100;
        if (Number.isFinite(pr) && pr > 0) btcPriceUsd = Number(pr.toFixed(2));
        if (Number.isFinite(chg)) btcChange24hPct = Number(chg.toFixed(2));
      } else if (sym === 'ETHUSDT' && ethPriceUsd === null) {
        const pr = parseFloat(String(row.lastPr || '0'));
        const chg = parseFloat(String(row.change24h || '0')) * 100;
        if (Number.isFinite(pr) && pr > 0) ethPriceUsd = Number(pr.toFixed(2));
        if (Number.isFinite(chg)) ethChange24hPct = Number(chg.toFixed(2));
      }
    }
  }

  // Compute deterministic macro risk regime from real observed percentage moves
  const signals: number[] = [];
  if (btcChange24hPct !== null) signals.push(btcChange24hPct);
  if (ethChange24hPct !== null) signals.push(ethChange24hPct);
  if (spyChangePct !== null) signals.push(spyChangePct * 2.5); // scale equity beta to crypto volatility
  if (qqqChangePct !== null) signals.push(qqqChangePct * 2.0);

  const avgMacroSignal =
    signals.length > 0 ? signals.reduce((a, b) => a + b, 0) / signals.length : 0;

  let regime: MacroRegimeSnapshot['regime'] = 'NEUTRAL';
  if (avgMacroSignal >= 1.5) regime = 'RISK_ON';
  else if (avgMacroSignal <= -2.0) regime = 'RISK_OFF';

  const sourceLabel = configured
    ? finnhubCallsSucceeded > 0
      ? 'Finnhub Live API + Bitget Spot V2'
      : 'Bitget Spot V2 (Finnhub degraded)'
    : 'Bitget Spot V2 (Set FINNHUB_API_KEY for SPY/QQQ & News)';

  const macro: MacroRegimeSnapshot = {
    regime,
    finnhubConfigured: configured,
    btcPriceUsd,
    btcChange24hPct,
    ethPriceUsd,
    ethChange24hPct,
    spyChangePct,
    qqqChangePct,
    headlines,
    source: sourceLabel,
    fetchedAt: nowIso,
  };

  const health: SourceHealthEntry = {
    provider: 'Finnhub Market Data & Macro',
    status: !configured
      ? 'DEGRADED'
      : finnhubCallsSucceeded >= 3
        ? 'OK'
        : finnhubCallsSucceeded > 0
          ? 'DEGRADED'
          : 'FAILED',
    latencyMs: Date.now() - started,
    checkedAt: nowIso,
    httpStatus: lastHttpStatus,
    errorCount: finnhubErrorCount,
    message: !configured
      ? 'FINNHUB_API_KEY unset on server; Bitget Spot V2 BTC/ETH regime active'
      : `${finnhubCallsSucceeded}/5 Finnhub feeds OK · Regime ${regime}`,
  };

  return { macro, health };
}

export interface LiveCandleSeries {
  closes: number[];
  lows: number[];
  highs: number[];
  volumes: number[];
  source: string;
  timeframeHours: number;
  verified: boolean;
}

/**
 * Multi-tier live hourly OHLCV candle waterfall for deterministic log-return σ and OLS regression:
 *   1. Finnhub /crypto/candle (when FINNHUB_API_KEY is configured and entitled)
 *   2. Bitget Spot V2 public 1h candles (when token has an active Bitget USDT pair)
 *   3. GeckoTerminal on-chain DEX pool 1h OHLCV (for non-CEX DEX tokens)
 * Never synthesizes fake candles or ASCII-hash noise.
 */
export async function fetchLiveHourlyCandlesWaterfall(params: {
  symbol: string;
  chainKey: string;
  pairAddress: string;
  hasBitgetSpot: boolean;
}): Promise<LiveCandleSeries> {
  const sym = params.symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cacheKey = `candles:${params.chainKey}:${params.pairAddress.toLowerCase()}:${sym}`;
  const cached = getCached<LiveCandleSeries>(cacheKey);
  if (cached) return cached;

  // Tier 1: Finnhub /crypto/candle (if configured and CEX symbol likely exists)
  if (isFinnhubConfigured() && params.hasBitgetSpot && sym.length >= 2) {
    const toSec = Math.floor(Date.now() / 1000);
    const fromSec = toSec - 48 * 3600;
    const fhRes = await finnhubGet<{
      s?: string;
      c?: number[];
      l?: number[];
      h?: number[];
      v?: number[];
    }>(
      `/crypto/candle?symbol=${encodeURIComponent(`BINANCE:${sym}USDT`)}&resolution=60&from=${fromSec}&to=${toSec}`,
      300_000
    );

    if (
      fhRes.ok &&
      fhRes.data?.s === 'ok' &&
      Array.isArray(fhRes.data.c) &&
      fhRes.data.c.length >= 6
    ) {
      const closes = fhRes.data.c.filter((n) => Number.isFinite(n) && n > 0);
      if (closes.length >= 6) {
        const series: LiveCandleSeries = {
          closes,
          lows: Array.isArray(fhRes.data.l) ? fhRes.data.l : closes,
          highs: Array.isArray(fhRes.data.h) ? fhRes.data.h : closes,
          volumes: Array.isArray(fhRes.data.v) ? fhRes.data.v : [],
          source: 'Finnhub /crypto/candle (1h)',
          timeframeHours: 1,
          verified: true,
        };
        setCached(cacheKey, series, 300_000);
        return series;
      }
    }
  }

  // Tier 2: Bitget Spot V2 public 1h candles
  if (params.hasBitgetSpot && sym.length >= 2) {
    try {
      const bgRes = await fetch(
        `https://api.bitget.com/api/v2/spot/market/candles?symbol=${encodeURIComponent(`${sym}USDT`)}&granularity=1h&limit=48`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'GoldenGermHunter-QuantEngine/3.3' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (bgRes.ok) {
        const json = (await bgRes.json()) as { code?: string; data?: string[][] };
        if (json?.code === '00000' && Array.isArray(json.data) && json.data.length >= 6) {
          // Bitget returns [ts, open, high, low, close, baseVol, quoteVol] — sort ascending by timestamp
          const sorted = [...json.data].sort((a, b) => Number(a[0]) - Number(b[0]));
          const closes = sorted.map((r) => parseFloat(r[4])).filter((n) => Number.isFinite(n) && n > 0);
          const highs = sorted.map((r) => parseFloat(r[2])).filter((n) => Number.isFinite(n) && n > 0);
          const lows = sorted.map((r) => parseFloat(r[3])).filter((n) => Number.isFinite(n) && n > 0);
          const volumes = sorted.map((r) => parseFloat(r[6] || r[5] || '0')).filter((n) => Number.isFinite(n) && n >= 0);

          if (closes.length >= 6) {
            const series: LiveCandleSeries = {
              closes,
              lows: lows.length === closes.length ? lows : closes,
              highs: highs.length === closes.length ? highs : closes,
              volumes,
              source: 'Bitget Spot V2 Candles (1h)',
              timeframeHours: 1,
              verified: true,
            };
            setCached(cacheKey, series, 300_000);
            return series;
          }
        }
      }
    } catch {
      // Fall through to GeckoTerminal pool OHLCV
    }
  }

  // Tier 3: GeckoTerminal on-chain DEX pool 1h OHLCV
  const geckoNet = GECKO_NET_BY_CHAIN[params.chainKey.toLowerCase()];
  if (geckoNet && params.pairAddress && params.pairAddress.length >= 20) {
    try {
      const gtRes = await fetch(
        `https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(geckoNet)}/pools/${encodeURIComponent(params.pairAddress)}/ohlcv/hour?aggregate=1&limit=48`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'GoldenGermHunter-QuantEngine/3.3' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (gtRes.ok) {
        const json = (await gtRes.json()) as {
          data?: { attributes?: { ohlcv_list?: number[][] } };
        };
        const list = json?.data?.attributes?.ohlcv_list;
        if (Array.isArray(list) && list.length >= 6) {
          // GeckoTerminal returns [ts, open, high, low, close, volume] newest-first -> sort ascending
          const sorted = [...list].sort((a, b) => Number(a[0]) - Number(b[0]));
          const closes = sorted.map((r) => Number(r[4])).filter((n) => Number.isFinite(n) && n > 0);
          const highs = sorted.map((r) => Number(r[2])).filter((n) => Number.isFinite(n) && n > 0);
          const lows = sorted.map((r) => Number(r[3])).filter((n) => Number.isFinite(n) && n > 0);
          const volumes = sorted.map((r) => Number(r[5] || 0)).filter((n) => Number.isFinite(n) && n >= 0);

          if (closes.length >= 6) {
            const series: LiveCandleSeries = {
              closes,
              lows: lows.length === closes.length ? lows : closes,
              highs: highs.length === closes.length ? highs : closes,
              volumes,
              source: 'GeckoTerminal Pool OHLCV (1h)',
              timeframeHours: 1,
              verified: true,
            };
            setCached(cacheKey, series, 300_000);
            return series;
          }
        }
      }
    } catch {
      // No OHLCV available
    }
  }

  return {
    closes: [],
    lows: [],
    highs: [],
    volumes: [],
    source: 'Unverified / No 1h OHLCV feed',
    timeframeHours: 1,
    verified: false,
  };
}
