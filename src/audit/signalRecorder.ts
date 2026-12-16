/**
 * Records scan snapshots as audit signals. Pure logic plus an injected store.
 *
 * Reference parameters: the product defines no stop or target. Every recorded signal therefore uses
 * the fixed audit reference values below, so counterfactual PnL is comparable across signals.
 * These are NOT trading recommendations and are shown as such in the UI.
 */

import { SignalRecord, SignalDecision } from './signalLedger';

export const REFERENCE_PARAMS = {
  stopPct: 0.1,
  targetPct: 0.2,
  horizonHours: 24,
} as const;

export const SIGNAL_STORAGE_KEY = 'germ.signals.v1';
export const MAX_STORED_SIGNALS = 500;

/** Minimal snapshot shape the recorder needs. Matches fields on GermSnapshot. */
export interface SnapshotLike {
  id: string;
  symbol: string;
  fetchedAt: string;
  priceUsd: number;
  status: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Converts a snapshot to a signal. Only QUALIFIED snapshots become signals. */
export function snapshotToSignal(snap: SnapshotLike): SignalRecord | null {
  if (snap.status !== 'QUALIFIED') return null;
  if (!(snap.priceUsd > 0) || !Number.isFinite(Date.parse(snap.fetchedAt))) return null;
  // No user-action flow exists yet, so every recorded signal is NOT_ACTED.
  const decision: SignalDecision = 'NOT_ACTED';
  return {
    id: snap.id,
    symbol: snap.symbol,
    generatedAt: snap.fetchedAt,
    entryPriceUsd: snap.priceUsd,
    stopPct: REFERENCE_PARAMS.stopPct,
    targetPct: REFERENCE_PARAMS.targetPct,
    horizonHours: REFERENCE_PARAMS.horizonHours,
    decision,
  };
}

/** Parses stored signals, dropping anything malformed rather than failing the whole history. */
export function loadSignals(store: KeyValueStore): SignalRecord[] {
  const raw = store.getItem(SIGNAL_STORAGE_KEY);
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSignalRecord);
  } catch {
    return [];
  }
}

function isSignalRecord(v: unknown): v is SignalRecord {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.symbol === 'string' &&
    typeof o.generatedAt === 'string' &&
    typeof o.entryPriceUsd === 'number' &&
    typeof o.stopPct === 'number' &&
    typeof o.targetPct === 'number' &&
    typeof o.horizonHours === 'number' &&
    typeof o.decision === 'string'
  );
}

/**
 * Adds new signals from snapshots. Existing ids are never overwritten, so a signal's recorded
 * entry and time cannot be changed by a later scan. Oldest entries are dropped beyond the cap.
 */
export const SIGNAL_SEEN_KEY = 'germ.signals.seen.v1';
/** Seen ids outlive the signal list, so an evicted signal is never re-recorded as new. */
export const MAX_SEEN_IDS = 5000;

function loadSeenIds(store: KeyValueStore): string[] {
  const raw = store.getItem(SIGNAL_SEEN_KEY);
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Adds new signals from snapshots. `accept` lets the caller apply a user filter before recording.
 * Ids are remembered in a separate bounded set, so eviction from the history never allows a
 * signal to be recorded twice.
 */
export function recordSnapshots(
  store: KeyValueStore,
  snapshots: SnapshotLike[],
  accept: (snap: SnapshotLike) => boolean = () => true,
): SignalRecord[] {
  const existing = loadSignals(store);
  const seenList = loadSeenIds(store);
  const known = new Set([...seenList, ...existing.map((s) => s.id)]);
  const additions: SignalRecord[] = [];
  for (const snap of snapshots) {
    if (known.has(snap.id)) continue;
    const sig = snapshotToSignal(snap);
    if (!sig || !accept(snap)) continue;
    additions.push(sig);
    known.add(sig.id);
    seenList.push(sig.id);
  }
  if (additions.length === 0) return existing;
  const merged = [...existing, ...additions].slice(-MAX_STORED_SIGNALS);
  store.setItem(SIGNAL_STORAGE_KEY, JSON.stringify(merged));
  store.setItem(SIGNAL_SEEN_KEY, JSON.stringify(seenList.slice(-MAX_SEEN_IDS)));
  return merged;
}
