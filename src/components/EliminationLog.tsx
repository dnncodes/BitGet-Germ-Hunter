import React from 'react';
import { ShieldAlert, XCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig, ScanRun } from '../engine/scanTypes';

interface EliminationLogProps {
  snapshots?: GermSnapshot[];
  scanConfig?: ScanConfig;
  scanRun?: ScanRun | null;
}

function formatUsdCompact(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0';
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

export const EliminationLog: React.FC<EliminationLogProps> = ({
  snapshots = [],
  scanConfig = DEFAULT_SCAN_CONFIG,
  scanRun = null,
}) => {
  const blockedSnapshots = snapshots.filter(
    (s) => s.status === 'DISQUALIFIED' || s.status === 'CONFLICTED'
  );
  const qualifiedCount = snapshots.filter((s) => s.status === 'QUALIFIED').length;
  const totalCount = snapshots.length;
  const rejectionRate =
    totalCount > 0 ? ((blockedSnapshots.length / totalCount) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      {/* Live Fail-Closed Hard Gate Manifest */}
      <div className="bg-[#121212] border border-red-500/40 p-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center space-x-3">
            <div className="w-7 h-7 bg-red-500/10 border border-red-500/40 flex items-center justify-center text-red-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                FAIL-CLOSED HARD-GATE ELIMINATION RULES (LIVE ENGINE)
              </h3>
              <p className="text-[10px] text-gray-400 font-mono">
                {totalCount > 0
                  ? `${blockedSnapshots.length} of ${totalCount} live universe tokens (${rejectionRate}%) blocked · ${qualifiedCount} qualified in run ${scanRun?.runId || 'active'}.`
                  : 'Every discovered token must pass all deterministic hard gates before qualification or execution.'}
              </p>
            </div>
          </div>
          {scanRun?.completedAt && (
            <span className="text-[10px] font-mono text-gray-500">
              Snapshot UTC: {scanRun.completedAt.slice(0, 19).replace('T', ' ')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-mono pt-1">
          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">GATE 1: SUB-${scanConfig.maxPriceUsd.toFixed(2)} CEILING</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              Strict price bound: 0 &lt; priceUsd ≤ ${scanConfig.maxPriceUsd.toFixed(2)}. Mega-unit tokens are excluded from sniper ranks.
            </p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">GATE 2: LIQUIDITY &amp; TURNOVER</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              Liquidity ≥ {formatUsdCompact(scanConfig.minLiquidityUsd)} and Vol/Liq within {scanConfig.minVlvRatio}x–{scanConfig.maxVlvBlowoffRatio}x bounds.
            </p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">GATE 3: MCAP &amp; FDV OVERHANG</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              Market Cap {formatUsdCompact(scanConfig.minMarketCapUsd)}–{formatUsdCompact(scanConfig.maxMarketCapUsd)}; FDV/MCap ≤ {scanConfig.maxFdvToMcapRatio}x.
            </p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">GATE 4: GOPLUS CONTRACT AUDIT</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              Fail-closed GoPlus/RugCheck verification required. Non-honeypot, tax ≤ {scanConfig.maxTaxPct}%, missing audit telemetry blocks trade.
            </p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">GATE 5: CROSS-SOURCE DIVERGENCE</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              DEX vs Bitget/CoinGecko divergence must be ≤ {scanConfig.maxSourceDivergencePct}%; conflicting feeds mark token CONFLICTED.
            </p>
          </div>

          <div className="bg-black p-2.5 border border-[#D4AF37]/30">
            <span className="text-[#D4AF37] font-bold text-[11px]">GATE 6: ANTI-BLOWOFF &amp; TTL ({scanConfig.ttlMinutes}M)</span>
            <p className="text-gray-400 mt-1 text-[10px]">
              Blocks vertical exhaustion candles (&gt;35% 1h / &gt;120% 24h) and expires snapshots automatically after {scanConfig.ttlMinutes} minutes.
            </p>
          </div>
        </div>
      </div>

      {/* Live Eliminated / Conflicted Tokens Table */}
      <div className="bg-[#121212] border border-[#333] p-4 shadow-xl">
        <h3 className="text-xs font-bold text-white font-mono mb-3 flex items-center gap-2 uppercase tracking-wider">
          <XCircle className="w-3.5 h-3.5 text-red-400" />
          <span>LIVE RUN BLOCKED &amp; CONFLICTED TOKENS ({blockedSnapshots.length})</span>
        </h3>

        {blockedSnapshots.length === 0 ? (
          <div className="p-8 bg-black border border-[#222] text-center font-mono text-xs text-gray-400 space-y-1">
            {totalCount === 0 ? (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto mb-1" />
                <p className="text-gray-300">No live scan snapshots loaded yet.</p>
                <p className="text-[10px] text-gray-500">
                  Run a live scan from the Radar tab to inspect real-time gate rejections.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5 text-[#00FF41] mx-auto mb-1" />
                <p className="text-gray-300">Zero tokens in the current live scan were blocked or conflicted.</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2 font-mono text-xs">
            {blockedSnapshots.map((snap) => (
              <div
                key={snap.id}
                className="p-3 bg-black border border-[#222] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 hover:border-gray-700 transition-colors"
              >
                <div className="flex items-start space-x-2.5 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 border font-bold text-[9px] shrink-0 mt-0.5 ${
                      snap.status === 'CONFLICTED'
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-red-500/10 border-red-500/40 text-red-400'
                    }`}
                  >
                    {snap.status}
                  </span>
                  <div className="min-w-0">
                    <div className="text-white font-bold text-xs flex flex-wrap items-center gap-1.5">
                      <span>${snap.symbol}</span>
                      <span className="text-gray-400 font-normal truncate">({snap.name})</span>
                      <span className="text-[10px] text-gray-500 font-normal">· {snap.chain}</span>
                    </div>
                    <div className="text-gray-500 text-[10px] mt-0.5 tabular-nums">
                      Price: ${snap.priceUsd < 0.01 ? snap.priceUsd.toFixed(6) : snap.priceUsd.toFixed(4)} | MC:{' '}
                      {formatUsdCompact(snap.marketCapUsd)} | Liq: {formatUsdCompact(snap.liquidityUsd)} | Audit:{' '}
                      <span className="text-gray-300">{snap.securityAuditStatus || 'UNVERIFIED'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-red-400 text-[11px] lg:text-right font-mono max-w-xl">
                  {snap.disqualificationReasons.length > 0
                    ? snap.disqualificationReasons.join(' · ')
                    : 'Failed hard gate check'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
