import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Activity, RefreshCw, AlertTriangle } from 'lucide-react';
import { bitgetService } from '../utils/bitgetService';
import { getFirebaseIdToken } from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';

interface ServerRiskState {
  killSwitchActive: boolean;
  killSwitchReason?: string | null;
  dailyRealizedPnlUsd: number;
  dailyUnrealizedPnlUsd: number;
  dailyDrawdownLimitPct: number;
  equityUsd: number;
  drawdownPct: number;
  drawdownTripped: boolean;
  updatedAt?: string;
}

export const RiskManagementDashboard: React.FC = () => {
  const { user } = useFirebase();
  const [equity, setEquity] = useState<number>(bitgetService.getTotalEquityUsd());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [botRules, setBotRules] = useState(bitgetService.getBotRules());
  const [serverRisk, setServerRisk] = useState<ServerRiskState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setEquity(bitgetService.getTotalEquityUsd());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
      setBotRules(bitgetService.getBotRules());
    });
    return unsub;
  }, []);

  const syncServerRisk = useCallback(async () => {
    setIsLoading(true);
    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        setServerRisk(null);
        return;
      }
      const res = await fetch('/api/risk/controls', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        const st = data.controls || data.state || data;
        const realized = Number(st.dailyRealizedPnlUsd || 0);
        const unrealized = Number(st.dailyUnrealizedPnlUsd || 0);
        const totalLoss = Math.min(0, realized + unrealized);
        const refEquity = Number(st.equityBaselineUsd || st.equityUsd || equity || 0);
        const limitPct = Number(st.maxDailyDrawdownPct || st.dailyDrawdownLimitPct || botRules.dailyLossLimitPct || 5);
        const ddPct = refEquity > 0 ? (Math.abs(totalLoss) / refEquity) * 100 : 0;
        setServerRisk({
          killSwitchActive: Boolean(st.killSwitchEngaged ?? st.killSwitchActive),
          killSwitchReason: st.killSwitchReason || null,
          dailyRealizedPnlUsd: realized,
          dailyUnrealizedPnlUsd: unrealized,
          dailyDrawdownLimitPct: limitPct,
          equityUsd: refEquity,
          drawdownPct: ddPct,
          drawdownTripped: Boolean(st.circuitBreakerTripped) || (refEquity > 0 && ddPct >= limitPct),
          updatedAt: st.updatedAt,
        });
      }
    } catch {
      // Keep current state
    } finally {
      setIsLoading(false);
    }
  }, [equity, botRules.dailyLossLimitPct]);

  useEffect(() => {
    syncServerRisk();
  }, [user, syncServerRisk]);

  const limitPct = serverRisk?.dailyDrawdownLimitPct ?? botRules.dailyLossLimitPct ?? 5;
  const currentDdPct = serverRisk?.drawdownPct ?? 0;
  const tripped = Boolean(serverRisk?.killSwitchActive || serverRisk?.drawdownTripped);

  return (
    <div className="space-y-4 font-mono">
      <div className="bg-[#121212] border border-[#2E2E2E] p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/40 text-[10px] font-bold uppercase flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>FIRESTORE-ENFORCED RISK &amp; DRAWDOWN BREAKER</span>
            </span>
            <span
              className={`px-2 py-0.5 border text-[10px] font-bold ${
                tripped
                  ? 'bg-red-950 text-red-400 border-red-500'
                  : 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/30'
              }`}
            >
              {serverRisk?.killSwitchActive
                ? '● KILL SWITCH ACTIVE'
                : serverRisk?.drawdownTripped
                ? '● DRAWDOWN BREAKER TRIPPED'
                : '● RISK ENVELOPE NOMINAL'}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white uppercase tracking-tight mt-1 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#D4AF37]" />
            <span>Server-Verified Account Drawdown &amp; Capital Limits</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Tracks live Bitget spot equity and server-persisted daily realized + unrealized PnL against your {limitPct}% hard circuit breaker. Synthetic stochastic equity charts have been removed.
          </p>
        </div>

        <button
          type="button"
          onClick={syncServerRisk}
          disabled={isLoading}
          className="px-3 py-1.5 bg-[#1A2029] hover:bg-[#232A35] border border-[#333] text-[#D4AF37] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>SYNC FIRESTORE STATE</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Daily Drawdown (Realized + Unrealized)</span>
          <div className={`text-xl font-bold mt-0.5 ${tripped ? 'text-red-400' : 'text-[#00FF41]'}`}>
            -{currentDdPct.toFixed(2)}%
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">Hard Limit: -{limitPct.toFixed(1)}%</span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Connected Bitget Equity</span>
          <div className="text-xl font-bold text-white mt-0.5">
            ${equity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            Free USDT: ${availableUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Max Single Order Cap</span>
          <div className="text-xl font-bold text-[#D4AF37] mt-0.5">
            ${botRules.maxSingleTradeUsd || 100}.00
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">Enforced pre-flight &amp; server-side</span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Circuit Breaker Status</span>
          <div className={`text-xl font-bold mt-0.5 ${tripped ? 'text-red-400' : 'text-[#00FF41]'}`}>
            {tripped ? 'LOCKED' : 'ARMED'}
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            {user ? 'Persisted in Firestore' : 'Sign in to sync per-user lock'}
          </span>
        </div>
      </div>

      {!user || equity <= 0 ? (
        <div className="bg-[#121212] border border-[#2E2E2E] p-6 text-center text-xs text-gray-400 space-y-1.5">
          <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto" />
          <p className="text-gray-200 font-semibold">
            {!user
              ? 'Sign in with Google to load your per-user Firestore Kill Switch & daily drawdown ledger.'
              : 'Connect live Bitget Spot V2 credentials in the vault to stream real account equity.'}
          </p>
        </div>
      ) : (
        <div className="bg-[#121212] border border-[#2E2E2E] p-4 text-xs space-y-2 tabular-nums">
          <div className="flex justify-between text-gray-400">
            <span>Daily Realized PnL (Firestore):</span>
            <span className="text-white font-bold">${(serverRisk?.dailyRealizedPnlUsd ?? 0).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-gray-400">
            <span>Daily Unrealized PnL (Firestore):</span>
            <span className="text-white font-bold">${(serverRisk?.dailyUnrealizedPnlUsd ?? 0).toFixed(2)}</span>
          </div>
          <div className="w-full bg-black h-2 border border-[#333] overflow-hidden mt-2">
            <div
              className={tripped ? 'h-full bg-red-500' : 'h-full bg-[#00FF41]'}
              style={{ width: `${Math.min(100, (currentDdPct / Math.max(0.1, limitPct)) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
