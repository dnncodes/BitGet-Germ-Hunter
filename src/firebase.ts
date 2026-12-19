import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  collection,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  increment,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { AlertDelivery, GermSnapshot, ScanRun } from './engine/scanTypes';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export const ADMIN_BOOTSTRAP_EMAIL = 'thengigidavid@gmail.com';
export const ADMIN_BOOTSTRAP_EMAILS = ['thengigidavid@gmail.com', 'dnncodes@gmail.com'];

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
    }
    return false;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

/** Completes a redirect sign-in started earlier. Resolves to null when no redirect was pending. */
export async function completeGoogleRedirect(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export interface FirestoreRiskControlState {
  userId: string;
  killSwitchEngaged: boolean;
  killSwitchReason: string;
  dailyDateUtc: string;
  equityBaselineUsd: number;
  dailyRealizedPnlUsd: number;
  dailyUnrealizedPnlUsd: number;
  maxDailyDrawdownPct: number;
  circuitBreakerTripped: boolean;
  updatedAt?: string;
}

export async function fetchUserRiskControlStateFromFirestore(
  userId: string
): Promise<FirestoreRiskControlState | null> {
  const path = `users/${userId}/risk_controls/state`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'risk_controls', 'state'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      userId: String(d.userId || userId),
      killSwitchEngaged: Boolean(d.killSwitchEngaged),
      killSwitchReason: String(d.killSwitchReason || ''),
      dailyDateUtc: String(d.dailyDateUtc || new Date().toISOString().slice(0, 10)),
      equityBaselineUsd: Number(d.equityBaselineUsd || 0),
      dailyRealizedPnlUsd: Number(d.dailyRealizedPnlUsd || 0),
      dailyUnrealizedPnlUsd: Number(d.dailyUnrealizedPnlUsd || 0),
      maxDailyDrawdownPct: Number(d.maxDailyDrawdownPct || 5),
      circuitBreakerTripped: Boolean(d.circuitBreakerTripped),
      updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function saveUserRiskControlStateToFirestore(
  userId: string,
  state: Omit<FirestoreRiskControlState, 'userId' | 'updatedAt'>
): Promise<boolean> {
  const path = `users/${userId}/risk_controls/state`;
  try {
    await setDoc(doc(db, 'users', userId, 'risk_controls', 'state'), {
      userId,
      killSwitchEngaged: Boolean(state.killSwitchEngaged),
      killSwitchReason: String(state.killSwitchReason || '').slice(0, 300),
      dailyDateUtc: String(state.dailyDateUtc || new Date().toISOString().slice(0, 10)).slice(0, 16),
      equityBaselineUsd: Math.max(0, Number(state.equityBaselineUsd || 0)),
      dailyRealizedPnlUsd: Number(state.dailyRealizedPnlUsd || 0),
      dailyUnrealizedPnlUsd: Number(state.dailyUnrealizedPnlUsd || 0),
      maxDailyDrawdownPct: Math.max(0.5, Math.min(50, Number(state.maxDailyDrawdownPct || 5))),
      circuitBreakerTripped: Boolean(state.circuitBreakerTripped),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
}

export async function fetchUserCommittedClientOidsFromFirestore(
  userId: string
): Promise<string[]> {
  const path = `users/${userId}/idempotency`;
  try {
    const q = query(collection(db, 'users', userId, 'idempotency'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data()?.clientOid || d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

// ============================================================================
// Typed Firestore Persistence Helpers (strictly matching firestore.rules)
// ============================================================================

export interface FirestoreUserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  tier: 'FREE' | 'PRO' | 'ELITE';
  scanCountToday: number;
  lastScanReset: string;
  riskBudgetUsd?: number;
  maxDrawdownPct?: number;
  bitgetConnected: boolean;
  bitgetMaskedKey?: string;
  bitgetEnvironment?: 'live' | 'demo' | 'none';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FirestoreWatchlistItem {
  id: string;
  userId: string;
  contractAddress: string;
  chain: string;
  ticker: string;
  tokenName: string;
  bitgetSymbol?: string;
  targetEntryPrice?: number;
  targetTakeProfit?: number;
  stopLoss?: number;
  asymmetricScore?: number;
  notes?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FirestoreTradeRecord {
  id: string;
  userId: string;
  orderId: string;
  clientOid: string;
  symbol: string;
  ticker?: string;
  contractAddress?: string;
  chain?: string;
  side: 'buy' | 'sell';
  orderType: 'limit' | 'market';
  price: number;
  size: number;
  totalUsd: number;
  feesUsd?: number;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  realizedPnlUsd?: number;
  status: 'FILLED' | 'PARTIAL' | 'OPEN' | 'CANCELLED' | 'FAILED';
  isRealAccount: boolean;
  executedAt: string;
  createdAt?: string;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function safeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email && ADMIN_BOOTSTRAP_EMAILS.includes(user.email) && user.emailVerified) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function fetchUserProfileFromFirestore(
  userId: string
): Promise<FirestoreUserProfile | null> {
  const path = `users/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    return snap.exists() ? (snap.data() as FirestoreUserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function updateUserTierInFirestore(
  userId: string,
  tier: 'FREE' | 'PRO' | 'ELITE'
): Promise<boolean> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      tier,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    return false;
  }
}

export async function ensureAndLoadUserProfile(
  user: User,
  bitgetMeta?: { connected: boolean; maskedKey?: string; environment?: 'live' | 'demo' | 'none' }
): Promise<FirestoreUserProfile | null> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  try {
    const snap = await getDoc(ref);
    const today = getTodayIsoDate();

    if (!snap.exists()) {
      const initialProfile: FirestoreUserProfile = {
        uid: user.uid,
        email: (user.email || `${user.uid}@users.goldengerm.local`).slice(0, 320),
        displayName: (user.displayName || 'Golden Germ Hunter').slice(0, 100),
        photoURL: (user.photoURL || '').slice(0, 500),
        tier: 'FREE',
        scanCountToday: 0,
        lastScanReset: today,
        riskBudgetUsd: 1000,
        maxDrawdownPct: 12,
        bitgetConnected: Boolean(bitgetMeta?.connected),
        bitgetMaskedKey: (bitgetMeta?.maskedKey || '').slice(0, 64),
        bitgetEnvironment: bitgetMeta?.environment || 'none',
      };
      await setDoc(ref, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return initialProfile;
    }

    const existing = snap.data() as FirestoreUserProfile;
    const isNewDay = existing.lastScanReset !== today;
    const nextMaskedKey = (bitgetMeta?.maskedKey ?? existing.bitgetMaskedKey ?? '').slice(0, 64);
    const nextEnv = bitgetMeta?.environment ?? existing.bitgetEnvironment ?? 'none';
    const nextConnected = bitgetMeta ? bitgetMeta.connected : existing.bitgetConnected;
    const bitgetChanged = Boolean(
      bitgetMeta &&
        (existing.bitgetConnected !== nextConnected ||
          (existing.bitgetMaskedKey || '') !== nextMaskedKey ||
          (existing.bitgetEnvironment || 'none') !== nextEnv)
    );

    if (isNewDay || bitgetChanged) {
      const patch: Record<string, any> = {
        updatedAt: serverTimestamp(),
      };
      if (isNewDay) {
        patch.scanCountToday = 0;
        patch.lastScanReset = today;
      }
      if (bitgetChanged) {
        patch.bitgetConnected = nextConnected;
        patch.bitgetMaskedKey = nextMaskedKey;
        patch.bitgetEnvironment = nextEnv;
      }
      await updateDoc(ref, patch);
      return {
        ...existing,
        scanCountToday: isNewDay ? 0 : existing.scanCountToday,
        lastScanReset: isNewDay ? today : existing.lastScanReset,
        bitgetConnected: nextConnected,
        bitgetMaskedKey: nextMaskedKey,
        bitgetEnvironment: nextEnv,
      };
    }

    return existing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

export async function incrementUserScanCount(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const existing = snap.data() as FirestoreUserProfile;
    const today = getTodayIsoDate();
    const isNewDay = existing.lastScanReset !== today;

    if (isNewDay) {
      await updateDoc(ref, {
        scanCountToday: 1,
        lastScanReset: today,
        updatedAt: serverTimestamp(),
      });
    } else if ((existing.scanCountToday || 0) < 10000) {
      await updateDoc(ref, {
        scanCountToday: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserWatchlist(userId: string): Promise<FirestoreWatchlistItem[]> {
  const path = `users/${userId}/watchlists`;
  try {
    const q = query(collection(db, 'users', userId, 'watchlists'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        contractAddress: data.contractAddress,
        chain: data.chain,
        ticker: data.ticker,
        tokenName: data.tokenName,
        bitgetSymbol: data.bitgetSymbol || '',
        targetEntryPrice: data.targetEntryPrice,
        targetTakeProfit: data.targetTakeProfit,
        stopLoss: data.stopLoss,
        asymmetricScore: data.asymmetricScore,
        notes: data.notes,
        isActive: Boolean(data.isActive),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function upsertUserWatchlistItem(
  userId: string,
  item: Omit<FirestoreWatchlistItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<boolean> {
  const docId = safeDocId(`${item.chain}_${item.contractAddress}`.toLowerCase());
  const path = `users/${userId}/watchlists/${docId}`;
  try {
    const ref = doc(db, 'users', userId, 'watchlists', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId,
        contractAddress: item.contractAddress.slice(0, 128),
        chain: item.chain.slice(0, 32),
        ticker: item.ticker.slice(0, 32),
        tokenName: item.tokenName.slice(0, 120),
        bitgetSymbol: (item.bitgetSymbol || '').slice(0, 32),
        targetEntryPrice: Math.max(0, Number(item.targetEntryPrice || 0)),
        targetTakeProfit: Math.max(0, Number(item.targetTakeProfit || 0)),
        stopLoss: Math.max(0, Number(item.stopLoss || 0)),
        asymmetricScore: Math.min(100, Math.max(0, Number(item.asymmetricScore || 0))),
        notes: (item.notes || '').slice(0, 1000),
        isActive: item.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      await updateDoc(ref, {
        userId: existing.userId,
        contractAddress: item.contractAddress.slice(0, 128),
        chain: item.chain.slice(0, 32),
        ticker: item.ticker.slice(0, 32),
        tokenName: item.tokenName.slice(0, 120),
        bitgetSymbol: (item.bitgetSymbol || '').slice(0, 32),
        targetEntryPrice: Math.max(0, Number(item.targetEntryPrice || 0)),
        targetTakeProfit: Math.max(0, Number(item.targetTakeProfit || 0)),
        stopLoss: Math.max(0, Number(item.stopLoss || 0)),
        asymmetricScore: Math.min(100, Math.max(0, Number(item.asymmetricScore || 0))),
        notes: (item.notes || '').slice(0, 1000),
        isActive: item.isActive,
        createdAt: existing.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
}

export async function deleteUserWatchlistItem(userId: string, contractAddress: string, chain: string): Promise<boolean> {
  const docId = safeDocId(`${chain}_${contractAddress}`.toLowerCase());
  const path = `users/${userId}/watchlists/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'watchlists', docId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    return false;
  }
}

export async function fetchUserTrades(userId: string): Promise<FirestoreTradeRecord[]> {
  const path = `users/${userId}/trades`;
  try {
    const q = query(collection(db, 'users', userId, 'trades'), orderBy('executedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        orderId: data.orderId,
        clientOid: data.clientOid,
        symbol: data.symbol,
        ticker: data.ticker,
        contractAddress: data.contractAddress,
        chain: data.chain,
        side: data.side,
        orderType: data.orderType,
        price: data.price,
        size: data.size,
        totalUsd: data.totalUsd,
        feesUsd: data.feesUsd,
        stopLossPrice: data.stopLossPrice,
        takeProfitPrice: data.takeProfitPrice,
        realizedPnlUsd: data.realizedPnlUsd,
        status: data.status,
        isRealAccount: Boolean(data.isRealAccount),
        executedAt: data.executedAt?.toDate ? data.executedAt.toDate().toISOString() : new Date().toISOString(),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function recordUserTrade(
  userId: string,
  trade: Omit<FirestoreTradeRecord, 'id' | 'userId' | 'createdAt' | 'executedAt'> & { executedAtMs?: number }
): Promise<boolean> {
  const docId = safeDocId(trade.clientOid || trade.orderId || `trade_${Date.now()}`);
  const path = `users/${userId}/trades/${docId}`;
  try {
    const ref = doc(db, 'users', userId, 'trades', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) return true; // Idempotent trade log

    const payload: Record<string, any> = {
      userId,
      orderId: String(trade.orderId).slice(0, 80),
      clientOid: String(trade.clientOid).slice(0, 64),
      symbol: String(trade.symbol).toUpperCase().slice(0, 32),
      ticker: (trade.ticker || '').toUpperCase().slice(0, 24),
      contractAddress: (trade.contractAddress || '').slice(0, 128),
      chain: (trade.chain || '').slice(0, 32),
      side: trade.side,
      orderType: trade.orderType,
      price: Math.max(0.00000001, Number(trade.price)),
      size: Math.max(0.00000001, Number(trade.size)),
      totalUsd: Math.min(100000, Math.max(0.01, Number(trade.totalUsd))),
      feesUsd: Math.max(0, Number(trade.feesUsd || 0)),
      stopLossPrice: Math.max(0, Number(trade.stopLossPrice || 0)),
      takeProfitPrice: Math.max(0, Number(trade.takeProfitPrice || 0)),
      realizedPnlUsd: Number(trade.realizedPnlUsd || 0),
      status: trade.status,
      isRealAccount: Boolean(trade.isRealAccount),
      executedAt: Timestamp.fromMillis(trade.executedAtMs || Date.now()),
      createdAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return false;
  }
}

export async function fetchReviewQueueFromFirestore(): Promise<any[]> {
  const path = 'review_queue';
  try {
    const q = query(collection(db, 'review_queue'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        token_address: data.tokenAddress,
        chain: data.chain,
        symbol: data.symbol,
        token_name: data.tokenName,
        reason: data.reason,
        status: data.status,
        reviewer_id: data.reviewerUid || null,
        reviewer_name: data.reviewerName || null,
        discrepancy_details: {
          primarySource: data.primarySource,
          secondarySource: data.secondarySource,
          primaryValue: data.primaryValue,
          secondaryValue: data.secondaryValue,
          deviationPct: data.deviationPct,
          description: data.description,
        },
        notes: data.notes || null,
        created_at: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        updated_at: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function createReviewQueueDoc(item: {
  id: string;
  tokenAddress: string;
  chain: string;
  symbol: string;
  tokenName: string;
  reason: string;
  primarySource?: string;
  primaryValue?: string | number | boolean;
  secondarySource?: string;
  secondaryValue?: string | number | boolean;
  deviationPct?: number;
  description: string;
  notes?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const docId = safeDocId(item.id);
  const path = `review_queue/${docId}`;
  const validReasons = new Set([
    'price_discrepancy',
    'liquidity_discrepancy',
    'honeypot_flag',
    'unlock_anomaly',
    'ungrounded_narrative',
    'bitget_divergence',
  ]);
  const safeReason = validReasons.has(item.reason) ? item.reason : 'price_discrepancy';

  try {
    const ref = doc(db, 'review_queue', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) return true;

    await setDoc(ref, {
      tokenAddress: item.tokenAddress.slice(0, 128),
      chain: item.chain.slice(0, 32),
      symbol: item.symbol.slice(0, 32),
      tokenName: item.tokenName.slice(0, 120),
      reason: safeReason,
      status: 'pending',
      submittedBy: user.uid,
      reviewerUid: '',
      reviewerName: '',
      primarySource: String(item.primarySource || '').slice(0, 64),
      primaryValue: String(item.primaryValue ?? '').slice(0, 128),
      secondarySource: String(item.secondarySource || '').slice(0, 64),
      secondaryValue: String(item.secondaryValue ?? '').slice(0, 128),
      deviationPct: Math.min(100000, Math.max(0, Number(item.deviationPct || 0))),
      description: (item.description || 'Discrepancy detected').slice(0, 1000),
      notes: (item.notes || '').slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return false;
  }
}

export async function updateReviewQueueDecisionDoc(
  id: string,
  status: 'approved' | 'rejected',
  reviewerName: string,
  notes: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const docId = safeDocId(id);
  const path = `review_queue/${docId}`;
  try {
    await updateDoc(doc(db, 'review_queue', docId), {
      status,
      reviewerUid: user.uid,
      reviewerName: reviewerName.slice(0, 100),
      notes: notes.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    return false;
  }
}

export async function updateReviewQueueNotesDoc(
  id: string,
  notes: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const docId = safeDocId(id);
  const path = `review_queue/${docId}`;
  try {
    await updateDoc(doc(db, 'review_queue', docId), {
      notes: notes.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    return false;
  }
}

// ============================================================================
// Live Scan Runs, Germ Snapshots & Alert Deliveries Firestore Persistence
// ============================================================================

export async function persistScanRunAndSnapshotsToFirestore(
  run: ScanRun,
  snapshots: GermSnapshot[]
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const runDocId = safeDocId(run.runId);
  const path = `scan_runs/${runDocId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'scan_runs', runDocId), {
      runId: runDocId,
      startedAt: run.startedAt,
      completedAt: run.completedAt ?? null,
      expiresAt: run.expiresAt,
      status: run.status,
      trigger: run.trigger,
      config: run.config,
      sourceHealth: run.sourceHealth,
      universeCount: run.universeCount,
      qualifiedCount: run.qualifiedCount,
      watchCount: run.watchCount,
      conflictedCount: run.conflictedCount,
      disqualifiedCount: run.disqualifiedCount,
      topSymbol: run.topSymbol ?? null,
      macroRegime: run.macroRegime ?? null,
      errorMessage: run.errorMessage ?? null,
      createdAt: serverTimestamp(),
    });

    // Prioritize QUALIFIED / WATCH / CONFLICTED snapshots and cap batch size at 24 for Firestore write quota efficiency
    const prioritizedSnapshots = [
      ...snapshots.filter((s) => s.status === 'QUALIFIED'),
      ...snapshots.filter((s) => s.status === 'WATCH'),
      ...snapshots.filter((s) => s.status === 'CONFLICTED'),
      ...snapshots.filter((s) => s.status === 'DISQUALIFIED'),
    ].slice(0, 24);

    for (const snap of prioritizedSnapshots) {
      const snapDocId = safeDocId(snap.id);
      batch.set(doc(db, 'germ_snapshots', snapDocId), {
        id: snapDocId,
        runId: runDocId,
        tokenId: snap.tokenId.slice(0, 160),
        symbol: snap.symbol.slice(0, 32),
        name: snap.name.slice(0, 120),
        chain: snap.chain.slice(0, 32),
        contractAddress: snap.contractAddress.slice(0, 128),
        pairAddress: (snap.pairAddress || '').slice(0, 128),
        quoteSymbol: (snap.quoteSymbol || 'USDC').slice(0, 24),
        dexId: (snap.dexId || 'dex').slice(0, 48),
        pairUrl: snap.pairUrl || '',
        discoveryOrigin: snap.discoveryOrigin,
        fetchedAt: snap.fetchedAt,
        expiresAt: snap.expiresAt,
        priceUsd: snap.priceUsd,
        secondaryPriceUsd: snap.secondaryPriceUsd ?? null,
        sourceDivergencePct: snap.sourceDivergencePct ?? null,
        priceChange1hPct: snap.priceChange1hPct,
        priceChange24hPct: snap.priceChange24hPct,
        priceChange7dPct: snap.priceChange7dPct ?? null,
        volume24hUsd: snap.volume24hUsd,
        liquidityUsd: snap.liquidityUsd,
        marketCapUsd: snap.marketCapUsd,
        fdvUsd: snap.fdvUsd,
        holderConcentrationPct: snap.holderConcentrationPct ?? null,
        unlockRiskScore: snap.unlockRiskScore ?? null,
        securityRiskScore: snap.securityRiskScore,
        securityAuditStatus: snap.securityAuditStatus || 'UNVERIFIED',
        quantScore: snap.quantScore,
        quantBreakdown: snap.quantBreakdown,
        qualScore: snap.qualScore,
        compositeScore: snap.compositeScore,
        rank: snap.rank ?? null,
        status: snap.status,
        disqualificationReasons: snap.disqualificationReasons.slice(0, 30),
        antiFloodFlags: snap.antiFloodFlags.slice(0, 20),
        tradePlan: snap.tradePlan,
        groundedNarrative: snap.groundedNarrative,
        provenance: snap.provenance,
        verifiedExchangeListings: snap.verifiedExchangeListings.slice(0, 30),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
}

export async function fetchLatestScanRunFromFirestore(): Promise<{
  run: ScanRun | null;
  snapshots: GermSnapshot[];
}> {
  const path = 'scan_runs';
  try {
    const runQuery = query(collection(db, 'scan_runs'), orderBy('createdAt', 'desc'), limit(1));
    const runSnap = await getDocs(runQuery);
    if (runSnap.empty) {
      return { run: null, snapshots: [] };
    }

    const runData = runSnap.docs[0].data() as ScanRun;
    const snapQuery = query(
      collection(db, 'germ_snapshots'),
      where('runId', '==', runData.runId),
      limit(30)
    );
    const snapDocs = await getDocs(snapQuery);
    const snapshots = snapDocs.docs.map((d) => d.data() as GermSnapshot);

    return { run: runData, snapshots };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return { run: null, snapshots: [] };
  }
}

export async function persistAlertDeliveryToFirestore(delivery: AlertDelivery): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const alertDocId = safeDocId(delivery.alertId);
  const path = `alert_deliveries/${alertDocId}`;

  try {
    await setDoc(doc(db, 'alert_deliveries', alertDocId), {
      alertId: alertDocId,
      dedupKey: delivery.dedupKey.slice(0, 200),
      runId: delivery.runId.slice(0, 80),
      tokenId: delivery.tokenId.slice(0, 160),
      symbol: delivery.symbol.slice(0, 32),
      tier: delivery.tier,
      channel: delivery.channel,
      payloadHash: delivery.payloadHash.slice(0, 128),
      payloadPreview: (delivery.payloadPreview || '').slice(0, 1000),
      deliveryStatus: delivery.deliveryStatus,
      errorMessage: delivery.errorMessage ? delivery.errorMessage.slice(0, 500) : null,
      deliveredAt: delivery.deliveredAt ?? null,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return false;
  }
}

export async function fetchAlertDeliveriesFromFirestore(maxCount = 25): Promise<AlertDelivery[]> {
  const path = 'alert_deliveries';
  try {
    const q = query(collection(db, 'alert_deliveries'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        alertId: data.alertId || d.id,
        dedupKey: data.dedupKey || '',
        runId: data.runId || '',
        tokenId: data.tokenId || '',
        symbol: data.symbol || '',
        tier: data.tier || 'RANK_1',
        channel: data.channel || 'TELEGRAM',
        payloadHash: data.payloadHash || '',
        payloadPreview: data.payloadPreview || '',
        deliveryStatus: data.deliveryStatus || 'DRY_RUN',
        errorMessage: data.errorMessage ?? null,
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : String(data.createdAt || ''),
        deliveredAt: data.deliveredAt ?? null,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}
