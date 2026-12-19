import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import { describeAuthError } from '../utils/authErrors';
import {
  subscribeToAuth,
  signInWithGoogle,
  signInWithGoogleRedirect,
  completeGoogleRedirect,
  signOutUser,
  testConnection,
  ensureAndLoadUserProfile,
  checkIsAdminUser,
  fetchUserWatchlist,
  upsertUserWatchlistItem,
  deleteUserWatchlistItem,
  fetchUserTrades,
  recordUserTrade,
  FirestoreUserProfile,
  FirestoreWatchlistItem,
  FirestoreTradeRecord,
} from '../firebase';
import { bitgetService } from '../utils/bitgetService';

interface FirebaseContextValue {
  user: User | null;
  profile: FirestoreUserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  firebaseConnected: boolean;
  isSigningIn: boolean;
  authError: string | null;
  watchlist: FirestoreWatchlistItem[];
  trades: FirestoreTradeRecord[];
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshWatchlist: () => Promise<void>;
  addToWatchlist: (item: Omit<FirestoreWatchlistItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  removeFromWatchlist: (contractAddress: string, chain: string) => Promise<void>;
  syncTradeRecord: (trade: Omit<FirestoreTradeRecord, 'id' | 'userId' | 'createdAt' | 'executedAt'> & { executedAtMs?: number }) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<FirestoreUserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseConnected, setFirebaseConnected] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Finish a redirect-based Google sign-in if one was started (popup-blocked fallback).
  useEffect(() => {
    completeGoogleRedirect().catch((err) => {
      const info = describeAuthError(err);
      console.error('Google redirect sign-in failed', info.code, err);
      setAuthError(info.message);
    });
  }, []);
  const [watchlist, setWatchlist] = useState<FirestoreWatchlistItem[]>([]);
  const [trades, setTrades] = useState<FirestoreTradeRecord[]>([]);

  const lastBitgetSyncKeyRef = useRef<string>('');

  const loadUserWorkspace = useCallback(async (u: User) => {
    const bgLive = bitgetService.getIsRealAccountActive();
    const bgMask = bitgetService.getMaskedKey();
    const bgEnv = bgLive ? 'live' : 'demo';
    lastBitgetSyncKeyRef.current = `${u.uid}:${bgLive}:${bgMask}:${bgEnv}`;
    const [loadedProfile, adminFlag, wl, tr] = await Promise.all([
      ensureAndLoadUserProfile(u, {
        connected: bgLive,
        maskedKey: bgMask,
        environment: bgEnv,
      }),
      checkIsAdminUser(u),
      fetchUserWatchlist(u.uid),
      fetchUserTrades(u.uid),
    ]);
    setProfile(loadedProfile);
    setIsAdmin(adminFlag);
    setWatchlist(wl);
    setTrades(tr);
  }, []);

  useEffect(() => {
    testConnection().then((ok) => setFirebaseConnected(ok));

    const unsubAuth = subscribeToAuth(async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await loadUserWorkspace(nextUser);
      } else {
        lastBitgetSyncKeyRef.current = '';
        setProfile(null);
        setIsAdmin(false);
        setWatchlist([]);
        setTrades([]);
      }
      setAuthReady(true);
    });

    return () => {
      unsubAuth();
    };
  }, [loadUserWorkspace]);

  useEffect(() => {
    if (!user) return;
    const unsubBitget = bitgetService.subscribe(() => {
      const bgLive = bitgetService.getIsRealAccountActive();
      const bgMask = bitgetService.getMaskedKey();
      const bgEnv = bgLive ? 'live' : 'demo';
      const nextKey = `${user.uid}:${bgLive}:${bgMask}:${bgEnv}`;
      if (lastBitgetSyncKeyRef.current === nextKey) return;
      lastBitgetSyncKeyRef.current = nextKey;

      ensureAndLoadUserProfile(user, {
        connected: bgLive,
        maskedKey: bgMask,
        environment: bgEnv,
      }).then((p) => {
        if (p) setProfile(p);
      });
    });

    return () => {
      unsubBitget();
    };
  }, [user]);

  const loginWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const info = describeAuthError(err);
      console.error('Google sign-in failed', info.code, err);
      if (info.canRetryWithRedirect) {
        try {
          await signInWithGoogleRedirect(); // leaves the page; completeGoogleRedirect() finishes it
          return;
        } catch (redirectErr) {
          setAuthError(describeAuthError(redirectErr).message);
        }
      } else {
        setAuthError(info.message);
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOutUser();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadUserWorkspace(user);
  }, [user, loadUserWorkspace]);

  const refreshWatchlist = useCallback(async () => {
    if (!user) return;
    const wl = await fetchUserWatchlist(user.uid);
    setWatchlist(wl);
  }, [user]);

  const addToWatchlist = useCallback(
    async (item: Omit<FirestoreWatchlistItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return;
      const ok = await upsertUserWatchlistItem(user.uid, item);
      if (ok) {
        const nowIso = new Date().toISOString();
        const docId = `${item.chain}_${item.contractAddress}`.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
        setWatchlist((prev) => [
          {
            ...item,
            id: docId,
            userId: user.uid,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          ...prev.filter(
            (w) =>
              !(
                w.contractAddress.toLowerCase() === item.contractAddress.toLowerCase() &&
                w.chain.toLowerCase() === item.chain.toLowerCase()
              )
          ),
        ]);
      }
    },
    [user]
  );

  const removeFromWatchlist = useCallback(
    async (contractAddress: string, chain: string) => {
      if (!user) return;
      const ok = await deleteUserWatchlistItem(user.uid, contractAddress, chain);
      if (ok) {
        setWatchlist((prev) =>
          prev.filter(
            (w) =>
              !(
                w.contractAddress.toLowerCase() === contractAddress.toLowerCase() &&
                w.chain.toLowerCase() === chain.toLowerCase()
              )
          )
        );
      }
    },
    [user]
  );

  const syncTradeRecord = useCallback(
    async (trade: Omit<FirestoreTradeRecord, 'id' | 'userId' | 'createdAt' | 'executedAt'> & { executedAtMs?: number }) => {
      if (!user) return;
      const ok = await recordUserTrade(user.uid, trade);
      if (ok) {
        const nowIso = new Date(trade.executedAtMs || Date.now()).toISOString();
        const docId = (trade.clientOid || trade.orderId || `trade_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
        setTrades((prev) => [
          {
            ...trade,
            id: docId,
            userId: user.uid,
            executedAt: nowIso,
            createdAt: nowIso,
          },
          ...prev.filter((t) => t.id !== docId),
        ]);
      }
    },
    [user]
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        authReady,
        firebaseConnected,
        isSigningIn,
        authError,
        watchlist,
        trades,
        loginWithGoogle,
        logout,
        refreshProfile,
        refreshWatchlist,
        addToWatchlist,
        removeFromWatchlist,
        syncTradeRecord,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
