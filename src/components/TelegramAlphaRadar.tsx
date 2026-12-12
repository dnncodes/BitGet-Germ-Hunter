import React, { useState } from 'react';
import { TelegramWebhookDiagnostic } from './TelegramWebhookDiagnostic';
import { AlertDelivery, GermSnapshot } from '../engine/scanTypes';
import { Send, Search, Radio, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';

interface TelegramAlphaRadarProps {
  alertDeliveries?: AlertDelivery[];
  snapshots?: GermSnapshot[];
  onOpenTelegramSummary?: (snapshot: GermSnapshot) => void;
}

export const TelegramAlphaRadar: React.FC<TelegramAlphaRadarProps> = ({
  alertDeliveries = [],
  snapshots = [],
  onOpenTelegramSummary,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');

  const qualifiedSnapshots = snapshots.filter((s) => s.status === 'QUALIFIED');
  const filteredDeliveries = alertDeliveries.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      d.symbol.toLowerCase().includes(q) ||
      d.payloadPreview.toLowerCase().includes(q) ||
      d.runId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Live Server-Side Bot API Diagnostic */}
      <TelegramWebhookDiagnostic />

      {/* Grounded Alert Candidates from Active Scan */}
      <div className="bg-[#121212] border border-[#333] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222] pb-2">
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] font-bold flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-sky-400" />
            LIVE QUALIFIED SUB-$1.00 ALERT CANDIDATES ({qualifiedSnapshots.length})
          </h2>
          <span className="text-[10px] font-mono text-gray-500">
            STRICT DEDUPLICATION: runId + tokenId + tier
          </span>
        </div>

        {qualifiedSnapshots.length === 0 ? (
          <div className="p-6 bg-black border border-[#222] text-center font-mono text-xs text-gray-400 space-y-1">
            <AlertTriangle className="w-4 h-4 text-amber-400 mx-auto" />
            <p className="text-gray-300">No QUALIFIED live snapshots ready for Telegram dispatch.</p>
            <p className="text-[10px] text-gray-500">
              Only tokens passing all fail-closed hard gates (including GoPlus audit) can trigger automated Telegram alerts.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {qualifiedSnapshots.slice(0, 6).map((snap) => (
              <div
                key={snap.id}
                className="p-3 bg-black border border-[#262626] flex flex-col justify-between gap-2 font-mono text-xs"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      #{snap.rank ?? '—'} ${snap.symbol}
                    </span>
                    <span className="text-[10px] text-[#00FF41] font-bold">
                      Score {snap.compositeScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
                    {snap.chain} · ${snap.priceUsd < 0.01 ? snap.priceUsd.toFixed(6) : snap.priceUsd.toFixed(4)} · Liq $
                    {(snap.liquidityUsd / 1000).toFixed(0)}K
                  </div>
                </div>
                {onOpenTelegramSummary && (
                  <button
                    type="button"
                    onClick={() => onOpenTelegramSummary(snap)}
                    className="w-full py-1.5 bg-[#1A2029] hover:bg-[#D4AF37] text-[#D4AF37] hover:text-black border border-[#D4AF37]/40 text-[10px] font-bold uppercase transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>Inspect &amp; Dispatch 6-Line Alert</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified Dispatched Alert Ledger */}
      <div className="bg-[#121212] border border-[#333] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-2.5">
          <h3 className="text-xs font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Send className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>VERIFIED TELEGRAM DISPATCH AUDIT LOG ({filteredDeliveries.length})</span>
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter dispatched ticker or runId..."
              className="w-full pl-8 pr-3 py-1 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        {filteredDeliveries.length === 0 ? (
          <div className="p-8 text-center bg-black border border-[#222] font-mono text-xs text-gray-400 space-y-1">
            <p className="text-gray-300">No Telegram alerts have been dispatched in this session.</p>
            <p className="text-[10px] text-gray-500">
              Select any qualified token from Radar or above to preview and broadcast a verified 6-line Telegram sniper alert.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredDeliveries.map((delivery) => (
              <div
                key={delivery.alertId}
                className="bg-black border border-[#262626] p-3 font-mono text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E1E1E] pb-1.5 text-[10px]">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 bg-[#1A1A1A] text-[#D4AF37] border border-[#333] font-bold">
                      ${delivery.symbol}
                    </span>
                    <span className="text-gray-400">Run: {delivery.runId}</span>
                    <span
                      className={`px-1.5 py-0.5 border font-bold ${
                        delivery.deliveryStatus === 'SENT'
                          ? 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10'
                          : delivery.deliveryStatus === 'DRY_RUN'
                          ? 'text-sky-400 border-sky-500/40 bg-sky-500/10'
                          : 'text-red-400 border-red-500/40 bg-red-500/10'
                      }`}
                    >
                      {delivery.deliveryStatus}
                    </span>
                  </div>
                  <span className="text-gray-500">
                    {(delivery.deliveredAt || delivery.createdAt).slice(0, 19).replace('T', ' ')} UTC
                  </span>
                </div>

                <pre className="text-[11px] text-gray-200 whitespace-pre-wrap leading-relaxed">
                  {delivery.payloadPreview}
                </pre>

                <div className="flex items-center justify-between text-[10px] text-gray-500 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-[#00FF41]" />
                    Dedupe Key: {delivery.dedupKey}
                  </span>
                  {delivery.errorMessage ? (
                    <span className="text-red-400 truncate max-w-xs">{delivery.errorMessage}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-sky-400">
                      Hash {delivery.payloadHash.slice(0, 10)} <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
