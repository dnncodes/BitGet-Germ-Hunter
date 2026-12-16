/**
 * Signal audit ledger and counterfactual PnL.
 *
 * Every generated signal is recorded with the decision made about it (taken, skipped, filtered).
 * Outcomes are then replayed against candles that occurred AFTER the signal time only.
 * Conservative fill rules:
 *  - Entry is the signal's recorded entry price (no slippage model here; stated, not hidden).
 *  - If a single candle touches both stop and target, the stop is assumed to hit first.
 *  - If neither is hit within the horizon, exit at the last close inside the horizon.
 *  - No candle data after the signal means NO_DATA; such signals are excluded from statistics
 *    and reported as a count, never silently treated as zero PnL.
 */

export type SignalDecision = 'TAKEN' | 'SKIPPED_BY_USER' | 'FILTERED_OUT' | 'NOT_ACTED';

/** Where to fetch candles for a signal. The server re-validates every field. */
export interface CandleRefs {
  pool?: { chain: string; address: string };
  bitgetSymbol?: string;
}

export interface SignalRecord {
  id: string;
  symbol: string;
  candleRefs?: CandleRefs;
  generatedAt: string; // ISO-8601 UTC
  entryPriceUsd: number;
  stopPct: number; // positive fraction, e.g. 0.1 = 10% below entry
  targetPct: number; // positive fraction, e.g. 0.2 = 20% above entry
  horizonHours: number;
  decision: SignalDecision;
}

export interface Candle {
  /** Candle open time, epoch milliseconds, UTC. */
  t: number;
  high: number;
  low: number;
  close: number;
}

/** PENDING: the horizon has not elapsed and neither stop nor target has been hit. Excluded from statistics. */
export type ExitReason = 'STOP' | 'TARGET' | 'HORIZON' | 'PENDING' | 'NO_DATA';

export interface Outcome {
  signalId: string;
  decision: SignalDecision;
  exitReason: ExitReason;
  exitPriceUsd: number | null;
  pnlPct: number | null;
}

const MS_PER_HOUR = 3_600_000;

/** Replays one signal against candles. Candles must be sorted ascending by time. */
export function replaySignal(signal: SignalRecord, candles: Candle[], nowMs: number = Date.now()): Outcome {
  const base = {
    signalId: signal.id,
    decision: signal.decision,
  };
  if (!(signal.entryPriceUsd > 0) || !(signal.stopPct > 0) || !(signal.targetPct > 0) || !(signal.horizonHours > 0)) {
    return { ...base, exitReason: 'NO_DATA', exitPriceUsd: null, pnlPct: null };
  }
  const start = Date.parse(signal.generatedAt);
  if (!Number.isFinite(start)) {
    return { ...base, exitReason: 'NO_DATA', exitPriceUsd: null, pnlPct: null };
  }
  const end = start + signal.horizonHours * MS_PER_HOUR;
  const stopPrice = signal.entryPriceUsd * (1 - signal.stopPct);
  const targetPrice = signal.entryPriceUsd * (1 + signal.targetPct);

  let lastClose: number | null = null;
  let sawCandle = false;
  for (const c of candles) {
    // Only candles whose open time is at or after the signal and before the horizon end.
    if (c.t < start) continue;
    if (c.t >= end) break;
    if (!Number.isFinite(c.high) || !Number.isFinite(c.low) || !Number.isFinite(c.close)) continue;
    sawCandle = true;
    if (c.low <= stopPrice) {
      return finish(base, 'STOP', stopPrice, signal.entryPriceUsd);
    }
    if (c.high >= targetPrice) {
      return finish(base, 'TARGET', targetPrice, signal.entryPriceUsd);
    }
    lastClose = c.close;
  }
  if (!sawCandle || lastClose === null) {
    return { ...base, exitReason: 'NO_DATA', exitPriceUsd: null, pnlPct: null };
  }
  // The trade is not finished until its horizon has elapsed; scoring it early would count an open trade.
  if (nowMs < end) {
    return { ...base, exitReason: 'PENDING', exitPriceUsd: null, pnlPct: null };
  }
  return finish(base, 'HORIZON', lastClose, signal.entryPriceUsd);
}

function finish(
  base: { signalId: string; decision: SignalDecision },
  exitReason: ExitReason,
  exitPriceUsd: number,
  entryPriceUsd: number,
): Outcome {
  return {
    ...base,
    exitReason,
    exitPriceUsd,
    pnlPct: (exitPriceUsd - entryPriceUsd) / entryPriceUsd,
  };
}

export interface LedgerSummary {
  totalSignals: number;
  withData: number;
  noData: number;
  /** Statistics over signals with data, for each grouping. */
  all: GroupStats;
  taken: GroupStats;
  /** Counterfactual: outcomes of signals that were NOT taken (skipped, filtered, or not acted). */
  missed: GroupStats;
}

export interface GroupStats {
  count: number;
  hitRate: number | null; // share of exits at TARGET
  stopRate: number | null;
  avgPnlPct: number | null;
  /** Sum of per-trade PnL fractions, equal-weighted (no capital sizing). */
  sumPnlPct: number;
}

function stats(outcomes: Outcome[]): GroupStats {
  const withPnl = outcomes.filter((o) => o.pnlPct !== null);
  const n = withPnl.length;
  if (n === 0) {
    return { count: 0, hitRate: null, stopRate: null, avgPnlPct: null, sumPnlPct: 0 };
  }
  const targets = withPnl.filter((o) => o.exitReason === 'TARGET').length;
  const stops = withPnl.filter((o) => o.exitReason === 'STOP').length;
  const sum = withPnl.reduce((acc, o) => acc + (o.pnlPct as number), 0);
  return {
    count: n,
    hitRate: targets / n,
    stopRate: stops / n,
    avgPnlPct: sum / n,
    sumPnlPct: sum,
  };
}

/**
 * Builds the audit summary. `candlesBySymbol` supplies the price path for each symbol.
 * Missing candles for a symbol produce NO_DATA outcomes, which are counted but not scored.
 */
/**
 * Candles are keyed by signal id, because one symbol can trade in several pools with different
 * price paths. Signals without an entry get no candles and are reported as NO_DATA.
 */
export function auditSignals(
  signals: SignalRecord[],
  candlesBySignalId: Record<string, Candle[]>,
  nowMs: number = Date.now(),
): { outcomes: Outcome[]; summary: LedgerSummary } {
  const outcomes = signals.map((s) => replaySignal(s, candlesBySignalId[s.id] ?? [], nowMs));
  // Only finished trades are scored. PENDING and NO_DATA are counted, never treated as results.
  const scored = outcomes.filter((o) => o.exitReason !== 'NO_DATA' && o.exitReason !== 'PENDING');
  const takenIds = new Set(signals.filter((s) => s.decision === 'TAKEN').map((s) => s.id));
  const taken = scored.filter((o) => takenIds.has(o.signalId));
  const missed = scored.filter((o) => !takenIds.has(o.signalId));
  return {
    outcomes,
    summary: {
      totalSignals: signals.length,
      withData: scored.length,
      noData: outcomes.length - scored.length,
      all: stats(scored),
      taken: stats(taken),
      missed: stats(missed),
    },
  };
}
