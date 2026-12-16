/**
 * Browser client for /api/candles. For each signal it tries the DEX pool first, then the Bitget
 * spot symbol. The first source that returns bars wins. Requests run with a small concurrency cap.
 * Failures are returned as "no candles", which the ledger reports as NO DATA; they are never zero PnL.
 */
import type { Candle, SignalRecord } from './signalLedger';

export type FetchFn = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

interface CandleApiResponse {
  success?: boolean;
  bars?: unknown;
}

function isBar(v: unknown): v is Candle {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.t === 'number' && typeof o.high === 'number' && typeof o.low === 'number' && typeof o.close === 'number';
}

async function requestBars(fetchFn: FetchFn, query: string): Promise<Candle[] | null> {
  try {
    const res = await fetchFn(`/api/candles?${query}`);
    if (!res.ok) return null;
    const body = (await res.json()) as CandleApiResponse;
    if (body.success !== true || !Array.isArray(body.bars)) return null;
    const bars = body.bars.filter(isBar);
    return bars.length > 0 ? bars : null;
  } catch {
    return null;
  }
}

/** Candles for one signal: pool first, then Bitget. Returns null when neither source has data. */
export async function fetchCandlesForSignal(signal: SignalRecord, fetchFn: FetchFn): Promise<Candle[] | null> {
  const refs = signal.candleRefs;
  if (!refs) return null;
  if (refs.pool) {
    const q = new URLSearchParams({
      source: 'pool',
      chain: refs.pool.chain,
      pool: refs.pool.address,
      limit: '200',
    });
    const bars = await requestBars(fetchFn, q.toString());
    if (bars) return bars;
  }
  if (refs.bitgetSymbol) {
    const q = new URLSearchParams({
      source: 'bitget',
      symbol: refs.bitgetSymbol,
      granularity: '1h',
      limit: '200',
    });
    const bars = await requestBars(fetchFn, q.toString());
    if (bars) return bars;
  }
  return null;
}

/** Candles for many signals, keyed by signal id. Signals with no data are omitted. */
export async function loadCandlesForSignals(
  signals: SignalRecord[],
  fetchFn: FetchFn,
  concurrency = 4,
): Promise<Record<string, Candle[]>> {
  const out: Record<string, Candle[]> = {};
  const queue = signals.filter((s) => s.candleRefs);
  let next = 0;
  const worker = async () => {
    while (next < queue.length) {
      const sig = queue[next++];
      const bars = await fetchCandlesForSignal(sig, fetchFn);
      if (bars) out[sig.id] = bars;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return out;
}
