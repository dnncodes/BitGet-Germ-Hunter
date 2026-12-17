/**
 * Server-side candle fetching for signal outcome auditing.
 *
 * Two sources, both public market data, both strictly validated before any outbound request:
 *  - Bitget spot candles for CEX symbols (symbol must match ^[A-Z0-9]{2,20}USDT$).
 *  - GeckoTerminal pool OHLCV for DEX pools (chain must be in the allowlist below; the pool address
 *    must match the EVM or Solana address shape). The host is fixed; the browser never supplies a URL,
 *    so this cannot be used as an open proxy.
 *
 * Output is always ascending by time, deduplicated, with non-finite or non-positive rows dropped.
 */

export type CandleSourceKind = 'BITGET_SPOT' | 'GECKOTERMINAL_POOL';

export interface CandleBar {
  /** Open time, epoch milliseconds, UTC. */
  t: number;
  high: number;
  low: number;
  close: number;
}

export interface CandleResult {
  ok: true;
  source: CandleSourceKind;
  bars: CandleBar[];
}
export interface CandleError {
  ok: false;
  reason: string;
}

const BITGET_HOST = 'https://api.bitget.com';
const GECKO_HOST = 'https://api.geckoterminal.com';
const FETCH_TIMEOUT_MS = 6000;

/** Chain key to GeckoTerminal network id. Extend only with verified network ids. */
export const GECKO_NETWORK_BY_CHAIN: Readonly<Record<string, string>> = {
  ethereum: 'eth',
  base: 'base',
  bsc: 'bsc',
  polygon: 'polygon_pos',
  arbitrum: 'arbitrum',
  optimism: 'optimism',
  solana: 'solana',
};

const BITGET_SYMBOL = /^[A-Z0-9]{2,20}USDT$/;
const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ALLOWED_BITGET_GRANULARITY = new Set(['1h', '4h', '1Dutc']);
const ALLOWED_LIMIT_MAX = 500;
const DEFAULT_LIMIT = 200;

function sortDedupe(bars: CandleBar[]): CandleBar[] {
  const byTime = new Map<number, CandleBar>();
  for (const b of bars) byTime.set(b.t, b); // last duplicate wins
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

function validBar(b: CandleBar): boolean {
  return (
    Number.isFinite(b.t) &&
    Number.isFinite(b.high) &&
    Number.isFinite(b.low) &&
    Number.isFinite(b.close) &&
    b.high > 0 &&
    b.low > 0 &&
    b.close > 0 &&
    b.high >= b.low
  );
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'GERM-AuditClient/1.0' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`upstream HTTP ${res.status}`);
  return res.json();
}

/** Bitget rows: [ts, open, high, low, close, baseVol, quoteVol, ...] as strings, newest first. */
/** Clamps a caller-supplied limit. Non-numeric input falls back to the default, never to NaN. */
function clampLimit(limit: number): number {
  const n = Number.isFinite(limit) ? Math.trunc(limit) : DEFAULT_LIMIT;
  return Math.min(Math.max(n, 1), ALLOWED_LIMIT_MAX);
}

export async function fetchBitgetCandles(
  symbol: string,
  granularity: string,
  limit: number,
): Promise<CandleResult | CandleError> {
  if (!BITGET_SYMBOL.test(symbol)) return { ok: false, reason: 'INVALID_SYMBOL' };
  if (!ALLOWED_BITGET_GRANULARITY.has(granularity)) return { ok: false, reason: 'INVALID_GRANULARITY' };
  const lim = clampLimit(limit);
  const url = `${BITGET_HOST}/api/v2/spot/market/candles?symbol=${encodeURIComponent(symbol)}&granularity=${encodeURIComponent(granularity)}&limit=${lim}`;
  try {
    const json = (await getJson(url)) as { code?: string; data?: unknown };
    if (json?.code !== '00000' || !Array.isArray(json.data)) return { ok: false, reason: 'UPSTREAM_BAD_RESPONSE' };
    const bars = (json.data as unknown[][])
      .filter((r) => Array.isArray(r))
      .map((r) => ({ t: Number(r[0]), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]) }))
      .map(({ t, high, low, close }) => ({ t, high, low, close }))
      .filter(validBar);
    return { ok: true, source: 'BITGET_SPOT', bars: sortDedupe(bars) };
  } catch {
    return { ok: false, reason: 'UPSTREAM_UNAVAILABLE' };
  }
}

/** GeckoTerminal rows: [ts, open, high, low, close, volume], newest first. */
export async function fetchPoolCandles(
  chain: string,
  poolAddress: string,
  limit: number,
): Promise<CandleResult | CandleError> {
  const network = GECKO_NETWORK_BY_CHAIN[chain];
  if (!network) return { ok: false, reason: 'CHAIN_NOT_ALLOWED' };
  const addressOk = chain === 'solana' ? SOLANA_ADDRESS.test(poolAddress) : EVM_ADDRESS.test(poolAddress);
  if (!addressOk) return { ok: false, reason: 'INVALID_POOL_ADDRESS' };
  const lim = clampLimit(limit);
  const url = `${GECKO_HOST}/api/v2/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=1&limit=${lim}`;
  try {
    const json = (await getJson(url)) as { data?: { attributes?: { ohlcv_list?: unknown[][] } } };
    const list = json?.data?.attributes?.ohlcv_list;
    if (!Array.isArray(list)) return { ok: false, reason: 'UPSTREAM_BAD_RESPONSE' };
    const bars = list
      .filter((r): r is unknown[] => Array.isArray(r))
      .map((r) => ({ t: Number(r[0]) * 1000, high: Number(r[2]), low: Number(r[3]), close: Number(r[4]) }))
      .filter(validBar);
    return { ok: true, source: 'GECKOTERMINAL_POOL', bars: sortDedupe(bars) };
  } catch {
    return { ok: false, reason: 'UPSTREAM_UNAVAILABLE' };
  }
}
