// src/server/riskStore.ts
// Per-user persistent Kill Switch, daily realized + unrealized drawdown circuit breaker,
// and Bitget clientOid idempotency registry, persisted in PostgreSQL.
// The caller's identity is the uid from a Firebase ID token already verified by firebaseAuthGuard;
// that uid is the only key used here, so one user can never read or write another user's rows.

import { getPool, ensureSchema } from './db';
import type { VerifiedFirebaseUser } from './firebaseAuthGuard';

export interface UserRiskControlState {
  userId: string;
  killSwitchEngaged: boolean;
  killSwitchReason: string;
  dailyDateUtc: string;
  equityBaselineUsd: number;
  dailyRealizedPnlUsd: number;
  dailyUnrealizedPnlUsd: number;
  maxDailyDrawdownPct: number;
  circuitBreakerTripped: boolean;
  updatedAt: string;
}

export interface IdempotencyRecord {
  userId: string;
  clientOid: string;
  runId: string;
  tokenId: string;
  symbol: string;
  side: 'buy' | 'sell';
  orderUsd: number;
  status: 'PENDING' | 'EXECUTED' | 'FAILED';
  orderId: string;
  createdAt: string;
}

export interface ExecutionGateEvaluation {
  allowed: boolean;
  code: 'OK' | 'KILL_SWITCH_ACTIVE' | 'DAILY_DRAWDOWN_LOCKED' | 'DUPLICATE_CLIENT_OID';
  reason: string | null;
  dailyNetPnlUsd: number;
  dailyDrawdownPct: number;
}

const DB_TIMEOUT_NOTE = 'Risk store database is unavailable.';

const riskCacheByUid = new Map<string, UserRiskControlState>();
const idempotencyCacheByUid = new Map<string, Map<string, IdempotencyRecord>>();

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Restricts a client-supplied order id to a safe, bounded token. */
export function sanitizeClientOid(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
}

export function createDefaultRiskControlState(userId: string): UserRiskControlState {
  return {
    userId,
    killSwitchEngaged: false,
    killSwitchReason: '',
    dailyDateUtc: todayUtc(),
    equityBaselineUsd: 0,
    dailyRealizedPnlUsd: 0,
    dailyUnrealizedPnlUsd: 0,
    maxDailyDrawdownPct: Number(process.env.BITGET_DAILY_DRAWDOWN_LIMIT_PCT || 5.0),
    circuitBreakerTripped: false,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure deterministic evaluator for server-side execution safety:
 * 1. Kill Switch check
 * 2. Daily realized + unrealized drawdown check against equity baseline
 * 3. clientOid idempotency check
 */
export function evaluateUserExecutionGate(
  state: UserRiskControlState,
  options: {
    clientOid?: string;
    existingClientOids?: Set<string> | Map<string, IdempotencyRecord>;
    overrideEquityUsd?: number;
  } = {}
): ExecutionGateEvaluation {
  const equity =
    typeof options.overrideEquityUsd === 'number' && options.overrideEquityUsd > 0
      ? options.overrideEquityUsd
      : state.equityBaselineUsd;

  const dailyNetPnlUsd = Number(
    ((state.dailyRealizedPnlUsd || 0) + (state.dailyUnrealizedPnlUsd || 0)).toFixed(2)
  );
  const dailyDrawdownPct =
    equity > 0 && dailyNetPnlUsd < 0
      ? Number(((Math.abs(dailyNetPnlUsd) / equity) * 100).toFixed(2))
      : 0;
  const maxDd = Math.max(0.5, Math.min(50, state.maxDailyDrawdownPct || 5.0));

  if (state.killSwitchEngaged) {
    return {
      allowed: false,
      code: 'KILL_SWITCH_ACTIVE',
      reason: `SERVER KILL SWITCH ENGAGED: ${state.killSwitchReason || 'Manual operator halt active.'}`,
      dailyNetPnlUsd,
      dailyDrawdownPct,
    };
  }

  if (state.circuitBreakerTripped || dailyDrawdownPct >= maxDd) {
    return {
      allowed: false,
      code: 'DAILY_DRAWDOWN_LOCKED',
      reason: `DAILY DRAWDOWN CIRCUIT BREAKER: Net daily loss ${dailyDrawdownPct.toFixed(2)}% ($${dailyNetPnlUsd.toFixed(2)}) reached limit -${maxDd.toFixed(1)}%.`,
      dailyNetPnlUsd,
      dailyDrawdownPct,
    };
  }

  if (options.clientOid && options.existingClientOids) {
    const cleanOid = sanitizeClientOid(options.clientOid);
    const exists = options.existingClientOids.has(cleanOid);
    if (exists) {
      return {
        allowed: false,
        code: 'DUPLICATE_CLIENT_OID',
        reason: `IDEMPOTENCY BLOCK: Order clientOid '${cleanOid}' was already committed for this account.`,
        dailyNetPnlUsd,
        dailyDrawdownPct,
      };
    }
  }

  return {
    allowed: true,
    code: 'OK',
    reason: null,
    dailyNetPnlUsd,
    dailyDrawdownPct,
  };
}

interface RiskRow {
  user_id: string;
  kill_switch_engaged: boolean;
  kill_switch_reason: string;
  daily_date_utc: string;
  equity_baseline_usd: string;
  daily_realized_pnl_usd: string;
  daily_unrealized_pnl_usd: string;
  max_daily_drawdown_pct: string;
  circuit_breaker_tripped: boolean;
  updated_at: Date;
}

function num(value: string | number | null | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Loads the caller's persisted risk state. Errors never fall back to optimistic defaults. */
export async function loadUserRiskControlState(
  user: VerifiedFirebaseUser,
  options: { requirePersisted?: boolean } = {}
): Promise<UserRiskControlState> {
  if (!user?.uid) {
    throw new Error('Authoritative risk state is unavailable.');
  }
  let row: RiskRow | undefined;
  try {
    await ensureSchema();
    const result = await getPool().query<RiskRow>(
      'SELECT * FROM risk_controls WHERE user_id = $1',
      [user.uid]
    );
    row = result.rows[0];
  } catch {
    throw new Error(`Unable to read authoritative risk state. ${DB_TIMEOUT_NOTE}`);
  }

  if (!row) {
    if (options.requirePersisted) {
      throw new Error('Authoritative risk state has not been persisted for this account.');
    }
    const initial = createDefaultRiskControlState(user.uid);
    riskCacheByUid.set(user.uid, initial);
    return initial;
  }

  const isNewDay = row.daily_date_utc !== todayUtc();
  const loaded: UserRiskControlState = {
    userId: user.uid,
    killSwitchEngaged: row.kill_switch_engaged === true,
    killSwitchReason: String(row.kill_switch_reason || ''),
    dailyDateUtc: todayUtc(),
    equityBaselineUsd: num(row.equity_baseline_usd, 0),
    dailyRealizedPnlUsd: isNewDay ? 0 : num(row.daily_realized_pnl_usd, 0),
    dailyUnrealizedPnlUsd: isNewDay ? 0 : num(row.daily_unrealized_pnl_usd, 0),
    maxDailyDrawdownPct: num(row.max_daily_drawdown_pct, 5.0),
    circuitBreakerTripped: !isNewDay && row.circuit_breaker_tripped === true,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
  riskCacheByUid.set(user.uid, loaded);
  return loaded;
}

/**
 * Persists per-user Kill Switch & Daily Drawdown state to PostgreSQL and updates the server cache.
 */
export async function saveUserRiskControlState(
  user: VerifiedFirebaseUser,
  patch: Partial<Omit<UserRiskControlState, 'userId' | 'updatedAt'>>
): Promise<{ state: UserRiskControlState; persisted: boolean }> {
  const current = await loadUserRiskControlState(user);
  const nextEquity =
    typeof patch.equityBaselineUsd === 'number' && Number.isFinite(patch.equityBaselineUsd) && patch.equityBaselineUsd >= 0
      ? Number(patch.equityBaselineUsd.toFixed(2))
      : current.equityBaselineUsd;
  const nextRealized =
    typeof patch.dailyRealizedPnlUsd === 'number' && Number.isFinite(patch.dailyRealizedPnlUsd)
      ? Number(patch.dailyRealizedPnlUsd.toFixed(2))
      : current.dailyRealizedPnlUsd;
  const nextUnrealized =
    typeof patch.dailyUnrealizedPnlUsd === 'number' && Number.isFinite(patch.dailyUnrealizedPnlUsd)
      ? Number(patch.dailyUnrealizedPnlUsd.toFixed(2))
      : current.dailyUnrealizedPnlUsd;
  const nextMaxDd =
    typeof patch.maxDailyDrawdownPct === 'number' && Number.isFinite(patch.maxDailyDrawdownPct)
      ? Math.max(0.5, Math.min(50, Number(patch.maxDailyDrawdownPct.toFixed(2))))
      : current.maxDailyDrawdownPct;

  const netPnl = nextRealized + nextUnrealized;
  const computedDdPct = nextEquity > 0 && netPnl < 0 ? (Math.abs(netPnl) / nextEquity) * 100 : 0;
  const tripped =
    typeof patch.circuitBreakerTripped === 'boolean'
      ? patch.circuitBreakerTripped || computedDdPct >= nextMaxDd
      : computedDdPct >= nextMaxDd;

  const nowIso = new Date().toISOString();
  const nextState: UserRiskControlState = {
    userId: user.uid,
    killSwitchEngaged:
      typeof patch.killSwitchEngaged === 'boolean' ? patch.killSwitchEngaged : current.killSwitchEngaged,
    killSwitchReason:
      typeof patch.killSwitchReason === 'string'
        ? patch.killSwitchReason.slice(0, 300)
        : current.killSwitchReason,
    dailyDateUtc: todayUtc(),
    equityBaselineUsd: nextEquity,
    dailyRealizedPnlUsd: nextRealized,
    dailyUnrealizedPnlUsd: nextUnrealized,
    maxDailyDrawdownPct: nextMaxDd,
    circuitBreakerTripped: tripped,
    updatedAt: nowIso,
  };

  let persisted = false;
  try {
    await getPool().query(
      `INSERT INTO risk_controls (
         user_id, kill_switch_engaged, kill_switch_reason, daily_date_utc,
         equity_baseline_usd, daily_realized_pnl_usd, daily_unrealized_pnl_usd,
         max_daily_drawdown_pct, circuit_breaker_tripped, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (user_id) DO UPDATE SET
         kill_switch_engaged      = EXCLUDED.kill_switch_engaged,
         kill_switch_reason       = EXCLUDED.kill_switch_reason,
         daily_date_utc           = EXCLUDED.daily_date_utc,
         equity_baseline_usd      = EXCLUDED.equity_baseline_usd,
         daily_realized_pnl_usd   = EXCLUDED.daily_realized_pnl_usd,
         daily_unrealized_pnl_usd = EXCLUDED.daily_unrealized_pnl_usd,
         max_daily_drawdown_pct   = EXCLUDED.max_daily_drawdown_pct,
         circuit_breaker_tripped  = EXCLUDED.circuit_breaker_tripped,
         updated_at               = EXCLUDED.updated_at`,
      [
        nextState.userId,
        nextState.killSwitchEngaged,
        nextState.killSwitchReason,
        nextState.dailyDateUtc,
        nextState.equityBaselineUsd,
        nextState.dailyRealizedPnlUsd,
        nextState.dailyUnrealizedPnlUsd,
        nextState.maxDailyDrawdownPct,
        nextState.circuitBreakerTripped,
        nowIso,
      ]
    );
    persisted = true;
  } catch {
    persisted = false;
  }

  if (persisted) riskCacheByUid.set(user.uid, nextState);
  return { state: nextState, persisted };
}

/**
 * Checks whether a clientOid has already been committed in the database or server memory for this user.
 */
export async function hasCommittedClientOid(
  user: VerifiedFirebaseUser,
  rawClientOid: string
): Promise<boolean> {
  const cleanOid = sanitizeClientOid(rawClientOid);
  if (!cleanOid) return false;

  const userMap = idempotencyCacheByUid.get(user.uid);
  if (userMap?.has(cleanOid)) return true;

  try {
    await ensureSchema();
    const result = await getPool().query(
      'SELECT 1 FROM order_idempotency WHERE user_id = $1 AND client_oid = $2',
      [user.uid, cleanOid]
    );
    return (result.rowCount ?? 0) > 0;
  } catch {
    // Transient lookup errors are not authoritative; the INSERT in claimClientOidIdempotency still guards.
    return false;
  }
}

/**
 * Atomically claims a clientOid for this user. The primary key (user_id, client_oid) makes the
 * INSERT race-safe: exactly one concurrent request can claim a given order id.
 */
export async function claimClientOidIdempotency(
  user: VerifiedFirebaseUser,
  record: Omit<IdempotencyRecord, 'userId' | 'createdAt'>
): Promise<{ claimed: boolean; duplicate: boolean; persisted: boolean }> {
  const cleanOid = sanitizeClientOid(record.clientOid);
  if (!cleanOid) return { claimed: false, duplicate: false, persisted: false };

  const userMap = idempotencyCacheByUid.get(user.uid);
  if (userMap?.has(cleanOid)) {
    return { claimed: false, duplicate: true, persisted: true };
  }

  const nowIso = new Date().toISOString();
  const fullRecord: IdempotencyRecord = {
    ...record,
    userId: user.uid,
    clientOid: cleanOid,
    createdAt: nowIso,
  };

  try {
    await ensureSchema();
    const result = await getPool().query(
      `INSERT INTO order_idempotency (
         user_id, client_oid, run_id, token_id, symbol, side,
         order_usd, status, order_id, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (user_id, client_oid) DO NOTHING`,
      [
        fullRecord.userId,
        fullRecord.clientOid,
        fullRecord.runId.slice(0, 80),
        fullRecord.tokenId.slice(0, 160),
        fullRecord.symbol.slice(0, 32),
        fullRecord.side,
        Number(fullRecord.orderUsd.toFixed(2)),
        fullRecord.status,
        fullRecord.orderId.slice(0, 80),
        nowIso,
      ]
    );

    if ((result.rowCount ?? 0) === 0) {
      return { claimed: false, duplicate: true, persisted: true };
    }

    const confirmedMap = userMap || new Map<string, IdempotencyRecord>();
    confirmedMap.set(cleanOid, fullRecord);
    idempotencyCacheByUid.set(user.uid, confirmedMap);
    return { claimed: true, duplicate: false, persisted: true };
  } catch {
    return { claimed: false, duplicate: false, persisted: false };
  }
}
