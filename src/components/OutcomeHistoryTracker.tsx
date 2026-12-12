import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { GermSnapshot, ScanRun } from '../engine/scanTypes';
import { copyToClipboardSafe } from '../utils/clipboard';
import { get_dexscreener_url } from '../utils/blockchain';

interface OutcomeHistoryTrackerProps {
  snapshots?: GermSnapshot[];
  scanRun?: ScanRun | null;
}

export const OutcomeHistoryTracker: React.FC<OutcomeHistoryTrackerProps> = ({
  snapshots = [],
  scanRun = null,
}) => {
  const { user, trades } = useFirebase();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);

  const handleCopy = (address: string) => {
    copyToClipboardSafe(address);
    setCopiedAddress(address);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trades.filter((t) => {
      if (!q) return true;
      return (
        t.symbol.toLowerCase().includes(q) ||
        t.orderId.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      );
    });
  }, [trades, searchQuery]);

  const filteredSnapshots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshots.filter((s) => {
      if (!q) return true;
      return (
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.contractAddress.toLowerCase().includes(q)
      );
    });
  }, [snapshots, searchQuery]);

  const closedTrades = trades.filter((t) => typeof t.realizedPnlUsd === 'number');
  const realizedPnlUsd = closedTrades.reduce((acc, t) => acc + (t.realizedPnlUsd || 0), 0);
  const winningTrades = closedTrades.filter((t) => (t.realizedPnlUsd || 0) > 0).length;
  const winRatePct =
    closedTrades.length > 0 ? ((winningTrades / closedTrades.length) * 100).toFixed(1) : '—';

  return (
    <div id="outcome-history-tracker-page" className="space-y-5 font-mono">
      {/* Header Banner */}
      <div className="bg-[#0D0D0D] border border-[#222] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 bg-[#D4AF37] text-black font-bold text-xs">
                VERIFIED EXECUTION &amp; AUDIT LEDGER
              </span>
              <span className="text-[11px] text-[#00FF41] border border-[#00FF41]/30 px-2 py-0.5 bg-[#00FF41]/10">
                FIRESTORE + LIVE SNAPSHOT PROVENANCE
              </span>
            </div>
            <h2 className="text-xl font-bold text-white font-sans mt-2 tracking-tight">
              Realized Trade Outcomes &amp; Active Scan Audit Trail
            </h2>
            <p className="text-xs text-gray-400 font-sans max-w-3xl mt-1 leading-relaxed">
              Zero fabricated historical call multiples. Tracks only verified Bitget orders logged to your Firestore account alongside the current live scan run&apos;s security and hard-gate audit ledger.
            </p>
          </div>
        </div>

        {/* Live Account & Scan KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-[#1C1C1C] tabular-nums">
          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] text-gray-500 uppercase">Logged User Trades</div>
            <div className="text-xl font-bold text-white mt-1">{trades.length}</div>
            <div className="text-[9px] text-gray-400">
              {user ? `Scoped to ${user.email || user.uid.slice(0, 8)}` : 'Sign in for cloud history'}
            </div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] text-gray-500 uppercase">Realized Win Rate</div>
            <div className="text-xl font-bold text-[#00FF41] mt-1">
              {winRatePct === '—' ? '—' : `${winRatePct}%`}
            </div>
            <div className="text-[9px] text-gray-400">
              {closedTrades.length} closed positions
            </div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] text-gray-500 uppercase">Realized PnL</div>
            <div
              className={`text-xl font-bold mt-1 ${
                realizedPnlUsd >= 0 ? 'text-[#00FF41]' : 'text-red-400'
              }`}
            >
              {realizedPnlUsd >= 0 ? '+' : '-'}${Math.abs(realizedPnlUsd).toFixed(2)}
            </div>
            <div className="text-[9px] text-gray-400">Verified Firestore fills</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] text-gray-500 uppercase">Active Run Snapshots</div>
            <div className="text-xl font-bold text-[#D4AF37] mt-1">{snapshots.length}</div>
            <div className="text-[9px] text-gray-400">
              {scanRun?.runId ? `Run ${scanRun.runId}` : 'Awaiting scan'}
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-[#0C0C0C] border border-[#222] p-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            id="input-history-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter logged trades or active scan snapshots by symbol, orderId, or contract..."
            className="w-full bg-black border border-[#333] pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
      </div>

      {/* Section 1: Verified User Trades from Firestore */}
      <div className="bg-[#0C0C0C] border border-[#222] overflow-hidden">
        <div className="p-3 bg-[#141414] border-b border-[#222] flex items-center justify-between text-xs">
          <span className="font-bold text-white uppercase flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Firestore Executed Order Ledger ({filteredTrades.length})</span>
          </span>
          <span className="text-[10px] text-gray-500">Per-User UID Isolated</span>
        </div>

        {filteredTrades.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-400 space-y-1.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto" />
            <p className="text-gray-200">
              {user
                ? 'No verified live trades have been logged for your account yet.'
                : 'Sign in with Google to view your persisted Firestore trade outcome ledger.'}
            </p>
            <p className="text-[10px] text-gray-500">
              Completed Bitget V2 sniper executions automatically record entry price, stop-loss, take-profit, and realized PnL here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead className="bg-[#101010] text-gray-400 border-b border-[#222] text-[10px] uppercase">
                <tr>
                  <th className="p-3">Symbol</th>
                  <th className="p-3">Side</th>
                  <th className="p-3">Entry Price</th>
                  <th className="p-3">Notional / Qty</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Realized PnL</th>
                  <th className="p-3">Order ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1C1C]">
                {filteredTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-[#161616]">
                    <td className="p-3 font-bold text-white">{t.symbol}</td>
                    <td className="p-3">
                      <span
                        className={`px-1.5 py-0.5 border text-[10px] font-bold uppercase ${
                          t.side === 'buy'
                            ? 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10'
                            : 'text-red-400 border-red-500/40 bg-red-500/10'
                        }`}
                      >
                        {t.side}
                      </span>
                    </td>
                    <td className="p-3 text-white">${t.price.toFixed(6)}</td>
                    <td className="p-3 text-gray-300">
                      ${t.notionalUsd.toFixed(2)} ({t.amount.toLocaleString()})
                    </td>
                    <td className="p-3 text-gray-300 uppercase">{t.status}</td>
                    <td className="p-3">
                      {typeof t.realizedPnlUsd === 'number' ? (
                        <span className={t.realizedPnlUsd >= 0 ? 'text-[#00FF41] font-bold' : 'text-red-400 font-bold'}>
                          {t.realizedPnlUsd >= 0 ? '+' : '-'}${Math.abs(t.realizedPnlUsd).toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-gray-500">Open / Unclosed</span>
                      )}
                    </td>
                    <td className="p-3 text-gray-500 text-[10px]">{t.orderId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Current Run Snapshot Audit Trail */}
      <div className="bg-[#0C0C0C] border border-[#222] overflow-hidden">
        <div className="p-3 bg-[#141414] border-b border-[#222] flex items-center justify-between text-xs">
          <span className="font-bold text-white uppercase flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Active Scan Run Security &amp; Gate Provenance ({filteredSnapshots.length})</span>
          </span>
          <span className="text-[10px] text-gray-500">
            {scanRun?.completedAt ? `UTC ${scanRun.completedAt.slice(0, 19).replace('T', ' ')}` : 'Live Stream'}
          </span>
        </div>

        {filteredSnapshots.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-500">
            <Activity className="w-4 h-4 mx-auto mb-1 text-gray-600" />
            No active scan snapshots match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead className="bg-[#101010] text-gray-400 border-b border-[#222] text-[10px] uppercase">
                <tr>
                  <th className="p-3">Token</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Liquidity / MCap</th>
                  <th className="p-3">Score</th>
                  <th className="p-3">GoPlus Audit</th>
                  <th className="p-3">Verdict</th>
                  <th className="p-3 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1C1C]">
                {filteredSnapshots.map((snap) => (
                  <tr key={snap.id} className="hover:bg-[#161616]">
                    <td className="p-3">
                      <div className="font-bold text-white">${snap.symbol}</div>
                      <div className="text-[10px] text-gray-500">{snap.chain} · {snap.name}</div>
                    </td>
                    <td className="p-3 text-white">
                      ${snap.priceUsd < 0.01 ? snap.priceUsd.toFixed(6) : snap.priceUsd.toFixed(4)}
                    </td>
                    <td className="p-3 text-gray-300 text-[11px]">
                      Liq ${(snap.liquidityUsd / 1000).toFixed(0)}K / MC ${(snap.marketCapUsd / 1e6).toFixed(1)}M
                    </td>
                    <td className="p-3 font-bold text-[#D4AF37]">{snap.compositeScore.toFixed(1)}</td>
                    <td className="p-3">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] border ${
                          snap.securityAuditStatus === 'VERIFIED'
                            ? 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10'
                            : 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                        }`}
                      >
                        {snap.securityAuditStatus || 'UNVERIFIED'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] border font-bold ${
                          snap.status === 'QUALIFIED'
                            ? 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10'
                            : snap.status === 'WATCH'
                            ? 'text-sky-400 border-sky-500/40 bg-sky-500/10'
                            : 'text-red-400 border-red-500/40 bg-red-500/10'
                        }`}
                      >
                        {snap.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(snap.contractAddress)}
                          className="px-2 py-0.5 bg-[#141414] border border-[#333] text-[10px] text-gray-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedAddress === snap.contractAddress ? (
                            <Check className="w-3 h-3 text-[#00FF41]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>CA</span>
                        </button>
                        <a
                          href={snap.pairUrl || get_dexscreener_url(snap.contractAddress, snap.chain)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 bg-[#141414] border border-[#333] text-[10px] text-gray-300 hover:text-white inline-flex items-center gap-1"
                        >
                          <span>DEX</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
