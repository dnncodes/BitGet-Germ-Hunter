// src/server/firestoreRiskStore.ts
// Per-user persistent Kill Switch, daily realized + unrealized drawdown circuit breaker,
// and Bitget clientOid idempotency registry backed by Firestore REST API (enforced by firestore.rules
// using the caller's verified Firebase ID token) with write-through per-uid server cache.

import { getFirebaseRuntimeConfig, VerifiedFirebaseUser } from './firebaseAuthGuard';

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

const riskCacheByUid = new Map<string, UserRiskControlState>();
const idempotencyCacheByUid = new Map<string, Map<string, IdempotencyRecord>>();

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeFirestoreDocId(raw: string): string {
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
    const cleanOid = sanitizeFirestoreDocId(options.clientOid);
    const exists =
      options.existingClientOids instanceof Map
        ? options.existingClientOids.has(cleanOid)
        : options.existingClientOids.has(cleanOid);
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

function buildFirestoreDocUrl(docPath: string): string | null {
  const { projectId, firestoreDatabaseId } = getFirebaseRuntimeConfig();
  if (!projectId) return null;
  const dbId = encodeURIComponent(firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbId}/documents/${docPath}`;
}

function fromFsValue(v: any): any {
  if (!v || typeof v !== 'object') return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  return undefined;
}

function toFsValue(val: unknown): Record<string, any> {
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  return { stringValue: String(val ?? '') };
}

/**
 * Loads per-user Kill Switch & Daily Drawdown state from Firestore (authoritative)
 * using the caller's verified Firebase ID token, falling back to server cache if unreachable.
 */
export async function loadUserRiskControlState(
  user: VerifiedFirebaseUser
): Promise<UserRiskControlState> {
  const cached = riskCacheByUid.get(user.uid);
  const url = buildFirestoreDocUrl(`users/${encodeURIComponent(user.uid)}/risk_controls/state`);

  if (url && user.rawToken) {
    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${user.rawToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const doc = (await res.json()) as { fields?: Record<string, any> };
        const f = doc.fields || {};
        const storedDate = String(fromFsValue(f.dailyDateUtc) || todayUtc());
        const isNewDay = storedDate !== todayUtc();

        const loaded: UserRiskControlState = {
          userId: user.uid,
          killSwitchEngaged: Boolean(fromFsValue(f.killSwitchEngaged)),
          killSwitchReason: String(fromFsValue(f.killSwitchReason) || ''),
          dailyDateUtc: todayUtc(),
          equityBaselineUsd: Number(fromFsValue(f.equityBaselineUsd) || 0),
          dailyRealizedPnlUsd: isNewDay ? 0 : Number(fromFsValue(f.dailyRealizedPnlUsd) || 0),
          dailyUnrealizedPnlUsd: isNewDay ? 0 : Number(fromFsValue(f.dailyUnrealizedPnlUsd) || 0),
          maxDailyDrawdownPct: Number(fromFsValue(f.maxDailyDrawdownPct) || 5.0),
          circuitBreakerTripped: isNewDay ? false : Boolean(fromFsValue(f.circuitBreakerTripped)),
          updatedAt: String(fromFsValue(f.updatedAt) || new Date().toISOString()),
        };

        riskCacheByUid.set(user.uid, loaded);
        return loaded;
      }
    } catch {
      // Fall back to cache/default
    }
  }

  if (cached) {
    if (cached.dailyDateUtc !== todayUtc()) {
      const reset: UserRiskControlState = {
        ...cached,
        dailyDateUtc: todayUtc(),
        dailyRealizedPnlUsd: 0,
        dailyUnrealizedPnlUsd: 0,
        circuitBreakerTripped: false,
      };
      riskCacheByUid.set(user.uid, reset);
      return reset;
    }
    return cached;
  }

  const initial = createDefaultRiskControlState(user.uid);
  riskCacheByUid.set(user.uid, initial);
  return initial;
}

/**
 * Persists per-user Kill Switch & Daily Drawdown state to Firestore + write-through server cache.
 */
export async function saveUserRiskControlState(
  user: VerifiedFirebaseUser,
  patch: Partial<Omit<UserRiskControlState, 'userId' | 'updatedAt'>>
): Promise<{ state: UserRiskControlState; persistedToFirestore: boolean }> {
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

  riskCacheByUid.set(user.uid, nextState);

  let persistedToFirestore = false;
  const url = buildFirestoreDocUrl(`users/${encodeURIComponent(user.uid)}/risk_controls/state`);
  if (url && user.rawToken) {
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${user.rawToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            userId: toFsValue(nextState.userId),
            killSwitchEngaged: toFsValue(nextState.killSwitchEngaged),
            killSwitchReason: toFsValue(nextState.killSwitchReason),
            dailyDateUtc: toFsValue(nextState.dailyDateUtc),
            equityBaselineUsd: toFsValue(nextState.equityBaselineUsd),
            dailyRealizedPnlUsd: toFsValue(nextState.dailyRealizedPnlUsd),
            dailyUnrealizedPnlUsd: toFsValue(nextState.dailyUnrealizedPnlUsd),
            maxDailyDrawdownPct: toFsValue(nextState.maxDailyDrawdownPct),
            circuitBreakerTripped: toFsValue(nextState.circuitBreakerTripped),
            updatedAt: { timestampValue: nowIso },
          },
        }),
        signal: AbortSignal.timeout(4000),
      });
      persistedToFirestore = res.ok;
    } catch {
      persistedToFirestore = false;
    }
  }

  return { state: nextState, persistedToFirestore };
}

/**
 * Checks whether a clientOid has already been committed in Firestore or server memory for this user.
 */
export async function hasCommittedClientOid(
  user: VerifiedFirebaseUser,
  rawClientOid: string
): Promise<boolean> {
  const cleanOid = sanitizeFirestoreDocId(rawClientOid);
  if (!cleanOid) return false;

  const userMap = idempotencyCacheByUid.get(user.uid);
  if (userMap?.has(cleanOid)) return true;

  const url = buildFirestoreDocUrl(
    `users/${encodeURIComponent(user.uid)}/idempotency/${encodeURIComponent(cleanOid)}`
  );
  if (url && user.rawToken) {
    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${user.rawToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        return true;
      }
    } catch {
      // Ignore transient lookup errors; create precondition will still guard
    }
  }
  return false;
}

/**
 * Atomically claims a clientOid in Firestore (create-only, currentDocument.exists=false)
 * and records it in the per-user server cache so duplicate order replays are strictly blocked.
 */
export async function claimClientOidIdempotency(
  user: VerifiedFirebaseUser,
  record: Omit<IdempotencyRecord, 'userId' | 'createdAt'>
): Promise<{ claimed: boolean; duplicate: boolean; persistedToFirestore: boolean }> {
  const cleanOid = sanitizeFirestoreDocId(record.clientOid);
  let userMap = idempotencyCacheByUid.get(user.uid);
  if (!userMap) {
    userMap = new Map();
    idempotencyCacheByUid.set(user.uid, userMap);
  }
  if (userMap.has(cleanOid)) {
    return { claimed: false, duplicate: true, persistedToFirestore: false };
  }

  const nowIso = new Date().toISOString();
  const fullRecord: IdempotencyRecord = {
    ...record,
    userId: user.uid,
    clientOid: cleanOid,
    createdAt: nowIso,
  };

  let persistedToFirestore = false;
  const baseUrl = buildFirestoreDocUrl(`users/${encodeURIComponent(user.uid)}/idempotency`);
  if (baseUrl && user.rawToken) {
    try {
      // POST with ?documentId= enforces atomic create-only (returns 409 ALREADY_EXISTS on replay!)
      const res = await fetch(`${baseUrl}?documentId=${encodeURIComponent(cleanOid)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${user.rawToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            userId: toFsValue(fullRecord.userId),
            clientOid: toFsValue(fullRecord.clientOid),
            runId: toFsValue(fullRecord.runId.slice(0, 80)),
            tokenId: toFsValue(fullRecord.tokenId.slice(0, 160)),
            symbol: toFsValue(fullRecord.symbol.slice(0, 32)),
            side: toFsValue(fullRecord.side),
            orderUsd: toFsValue(Number(fullRecord.orderUsd.toFixed(2))),
            status: toFsValue(fullRecord.status),
            orderId: toFsValue(fullRecord.orderId.slice(0, 80)),
            createdAt: { timestampValue: nowIso },
          },
        }),
        signal: AbortSignal.timeout(4000),
      });

      if (res.status === 409) {
        userMap.set(cleanOid, fullRecord);
        return { claimed: false, duplicate: true, persistedToFirestore: true };
      }
      persistedToFirestore = res.ok;
    } catch {
      persistedToFirestore = false;
    }
  }

  userMap.set(cleanOid, fullRecord);
  return { claimed: true, duplicate: false, persistedToFirestore };
}
