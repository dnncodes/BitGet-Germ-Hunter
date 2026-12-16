/**
 * Bitget spot instrument registry: validation, normalisation and synchronisation diffs.
 *
 * Field names follow the `/api/v2/spot/public/symbols` payload as already consumed by server.ts
 * (symbol, baseCoin, quoteCoin, status, pricePrecision, quantityPrecision, minTradeUSDT).
 * They are NOT verified against a live response in this sandbox; the parser rejects anything
 * it cannot validate rather than guessing.
 *
 * Trading status is never assumed. Only an explicit "online" marks an instrument TRADABLE.
 */

export type InstrumentStatus = 'TRADABLE' | 'SUSPENDED' | 'UNKNOWN';

export interface SpotInstrument {
  symbol: string;
  baseCoin: string;
  quoteCoin: string;
  status: InstrumentStatus;
  rawStatus: string;
  pricePrecision: number;
  quantityPrecision: number;
  minTradeUsdt: number | null;
  provider: 'BITGET_SPOT_PUBLIC_SYMBOLS';
  lastSyncAt: string;
}

export type ParseResult = { ok: true; value: SpotInstrument } | { ok: false; error: string };

const SYMBOL_RE = /^[A-Z0-9]{2,30}$/;
const COIN_RE = /^[A-Z0-9]{1,20}$/;

const intInRange = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** Maps Bitget's raw status string. Anything not explicitly known stays UNKNOWN. */
export function mapInstrumentStatus(raw: string): InstrumentStatus {
  const s = raw.toLowerCase();
  if (s === 'online') return 'TRADABLE';
  if (s === 'halt' || s === 'gray' || s === 'offline' || s === 'suspend') return 'SUSPENDED';
  return 'UNKNOWN';
}

export function parseSpotInstrument(raw: unknown, syncedAtIso: string): ParseResult {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'not an object' };
  const r = raw as Record<string, unknown>;
  const symbol = typeof r.symbol === 'string' ? r.symbol.toUpperCase() : '';
  if (!SYMBOL_RE.test(symbol)) return { ok: false, error: `invalid symbol: ${String(r.symbol)}` };
  const baseCoin = typeof r.baseCoin === 'string' ? r.baseCoin.toUpperCase() : '';
  const quoteCoin = typeof r.quoteCoin === 'string' ? r.quoteCoin.toUpperCase() : '';
  if (!COIN_RE.test(baseCoin) || !COIN_RE.test(quoteCoin)) {
    return { ok: false, error: `invalid coins for ${symbol}` };
  }
  const pricePrecision = intInRange(r.pricePrecision, 0, 18);
  const quantityPrecision = intInRange(r.quantityPrecision, 0, 18);
  if (pricePrecision === null || quantityPrecision === null) {
    return { ok: false, error: `invalid precision for ${symbol}` };
  }
  const rawStatus = typeof r.status === 'string' ? r.status : 'unknown';
  const minRaw = r.minTradeUSDT;
  const minNum = minRaw === undefined || minRaw === null || minRaw === '' ? NaN : Number(minRaw);
  return {
    ok: true,
    value: {
      symbol,
      baseCoin,
      quoteCoin,
      status: mapInstrumentStatus(rawStatus),
      rawStatus,
      pricePrecision,
      quantityPrecision,
      minTradeUsdt: Number.isFinite(minNum) && minNum > 0 ? minNum : null,
      provider: 'BITGET_SPOT_PUBLIC_SYMBOLS',
      lastSyncAt: syncedAtIso,
    },
  };
}

export interface RegistryDiff {
  listed: string[];
  delisted: string[];
  statusChanged: { symbol: string; from: InstrumentStatus; to: InstrumentStatus }[];
  rejected: string[];
}

/** Parses a full catalogue payload. Invalid rows are reported, never silently dropped. */
export function parseCatalogue(rows: unknown[], syncedAtIso: string) {
  const instruments = new Map<string, SpotInstrument>();
  const rejected: string[] = [];
  for (const row of rows) {
    const res = parseSpotInstrument(row, syncedAtIso);
    if (res.ok === true) {
      if (instruments.has(res.value.symbol)) rejected.push(`duplicate symbol: ${res.value.symbol}`);
      else instruments.set(res.value.symbol, res.value);
    } else if (res.ok === false) {
      rejected.push(res.error);
    }
  }
  return { instruments, rejected };
}

/** Diff of two registry snapshots: listings, delistings and status transitions. */
export function diffRegistry(
  previous: Map<string, SpotInstrument>,
  next: Map<string, SpotInstrument>
): RegistryDiff {
  const listed = [...next.keys()].filter((s) => !previous.has(s)).sort();
  const delisted = [...previous.keys()].filter((s) => !next.has(s)).sort();
  const statusChanged: RegistryDiff['statusChanged'] = [];
  for (const [sym, inst] of next) {
    const prev = previous.get(sym);
    if (prev && prev.status !== inst.status) {
      statusChanged.push({ symbol: sym, from: prev.status, to: inst.status });
    }
  }
  return { listed, delisted, statusChanged, rejected: [] };
}
