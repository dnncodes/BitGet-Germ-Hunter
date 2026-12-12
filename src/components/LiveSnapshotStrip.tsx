import React, { useEffect, useState } from 'react';
import {
  FieldProvenance,
  GermSnapshot,
  ScanConfig,
  ScanRun,
  SourceHealthEntry,
} from '../engine/scanTypes';
import { formatPriceUsd } from '../engine/quantEngine';
import {
  Database,
  RefreshCw,
  SlidersHorizontal,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface LiveRunTelemetryPanelProps {
  run: ScanRun | null;
  isStale: boolean;
  remainingSeconds: number;
  isScanning: boolean;
  firestoreSyncedRunId: string | null;
  onTriggerLiveScan: () => void;
}

export const LiveRunTelemetryPanel: React.FC<LiveRunTelemetryPanelProps> = ({
  run,
  isStale,
  remainingSeconds,
  isScanning,
  firestoreSyncedRunId,
  onTriggerLiveScan,
}) => {
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const ttlCountdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const healthEntries: SourceHealthEntry[] = run
    ? (Object.values(run.sourceHealth || {}) as SourceHealthEntry[])
    : [];

  return (
    <div className="bg-[#0B0D10] border border-[#232A35] p-4 flex flex-col justify-between space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-[#232A35] pb-2.5">
        <span className="text-xs font-semibold text-white tracking-tight">
          Live Scan Run & Source Health
        </span>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
          {isScanning ? (
            <span className="text-[#D4AF37] font-semibold">SCANNING</span>
          ) : !run ? (
            <span className="text-slate-400">WARMING UP</span>
          ) : isStale ? (
            <span className="text-amber-400 font-semibold">STALE · TTL EXPIRED</span>
          ) : (
            <span className="text-emerald-400 font-semibold">LIVE · TTL {ttlCountdown}</span>
          )}
        </div>
      </div>

      {!run ? (
        <div className="py-4 space-y-2 text-xs text-slate-400">
          <p>Assembling live multi-chain discovery universe from DexScreener, Bitget Spot V2, and GoPlus...</p>
          <div className="h-2 bg-[#13171D] overflow-hidden">
            <div className="h-full w-2/5 bg-[#D4AF37]/60 animate-pulse" />
          </div>
        </div>
      ) : (
        <>
          {/* Funnel Metrics */}
          <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
            <div className="bg-[#13171D] border border-[#232A35] py-2 px-1">
              <div className="text-[10px] text-slate-400">Universe</div>
              <div className="text-sm font-semibold text-white">{run.universeCount}</div>
            </div>
            <div className="bg-[#13171D] border border-[#232A35] py-2 px-1">
              <div className="text-[10px] text-emerald-400">Qualified</div>
              <div className="text-sm font-semibold text-emerald-400">{run.qualifiedCount}</div>
            </div>
            <div className="bg-[#13171D] border border-[#232A35] py-2 px-1">
              <div className="text-[10px] text-amber-400">Watch</div>
              <div className="text-sm font-semibold text-amber-400">{run.watchCount}</div>
            </div>
            <div className="bg-[#13171D] border border-[#232A35] py-2 px-1">
              <div className="text-[10px] text-red-400">Blocked</div>
              <div className="text-sm font-semibold text-red-400">
                {run.conflictedCount + run.disqualifiedCount}
              </div>
            </div>
          </div>

          {/* Macro Regime Context (Finnhub Equities + Bitget BTC/ETH) */}
          {run.macroRegime && (
            <div
              data-testid="macro-regime-strip"
              className="bg-[#13171D] border border-[#232A35] px-2.5 py-2 space-y-1 text-[11px] font-mono tabular-nums"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Macro Regime</span>
                <span
                  className={`font-semibold ${
                    run.macroRegime.regime === 'RISK_ON'
                      ? 'text-emerald-400'
                      : run.macroRegime.regime === 'RISK_OFF'
                        ? 'text-red-400'
                        : 'text-amber-400'
                  }`}
                >
                  {run.macroRegime.regime.replace('_', '-')} ·{' '}
                  {run.macroRegime.finnhubConfigured ? 'Finnhub Live' : 'Bitget Fallback'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-300">
                <span>
                  BTC:{' '}
                  <strong
                    className={
                      (run.macroRegime.btcChange24hPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }
                  >
                    {run.macroRegime.btcChange24hPct !== null
                      ? `${run.macroRegime.btcChange24hPct >= 0 ? '+' : ''}${run.macroRegime.btcChange24hPct.toFixed(2)}%`
                      : 'N/A'}
                  </strong>
                </span>
                <span>
                  ETH:{' '}
                  <strong
                    className={
                      (run.macroRegime.ethChange24hPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }
                  >
                    {run.macroRegime.ethChange24hPct !== null
                      ? `${run.macroRegime.ethChange24hPct >= 0 ? '+' : ''}${run.macroRegime.ethChange24hPct.toFixed(2)}%`
                      : 'N/A'}
                  </strong>
                </span>
                {run.macroRegime.spyChangePct !== null && (
                  <span>
                    SPY:{' '}
                    <strong className={run.macroRegime.spyChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {run.macroRegime.spyChangePct >= 0 ? '+' : ''}
                      {run.macroRegime.spyChangePct.toFixed(2)}%
                    </strong>
                  </span>
                )}
                {run.macroRegime.qqqChangePct !== null && (
                  <span>
                    QQQ:{' '}
                    <strong className={run.macroRegime.qqqChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {run.macroRegime.qqqChangePct >= 0 ? '+' : ''}
                      {run.macroRegime.qqqChangePct.toFixed(2)}%
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Per-Source Live Health */}
          <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
            {healthEntries.map((entry) => (
              <div
                key={entry.provider}
                className="flex items-center justify-between gap-2 text-slate-300"
              >
                <span className="truncate">{entry.provider}</span>
                <span className="shrink-0 text-slate-400">
                  <span
                    className={
                      entry.status === 'OK'
                        ? 'text-emerald-400 font-semibold'
                        : entry.status === 'DEGRADED'
                          ? 'text-amber-400 font-semibold'
                          : 'text-red-400 font-semibold'
                    }
                  >
                    {entry.status}
                  </span>
                  {' · '}
                  {entry.latencyMs}ms
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="pt-2 border-t border-[#232A35] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
        <span className="truncate">
          {run ? `${run.runId} · ${(run.completedAt || run.startedAt).slice(11, 19)} UTC` : 'Awaiting first run'}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {run && firestoreSyncedRunId === run.runId && (
            <span className="text-emerald-400 inline-flex items-center gap-1">
              <Database className="w-3 h-3" />
              Firestore Synced
            </span>
          )}
          <button
            onClick={onTriggerLiveScan}
            disabled={isScanning}
            className="text-[#D4AF37] hover:text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GateConfigPanelProps {
  config: ScanConfig;
  isScanning: boolean;
  onApplyAndScan: (nextConfig: ScanConfig) => void;
}

export const GateConfigPanel: React.FC<GateConfigPanelProps> = ({
  config,
  isScanning,
  onApplyAndScan,
}) => {
  const [draft, setDraft] = useState<ScanConfig>(config);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyAndScan(draft);
  };

  return (
    <form
      data-testid="gate-config-panel"
      onSubmit={handleSubmit}
      className="bg-[#13171D] border border-[#232A35] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232A35] pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Sub-$1.00 Sniper Hard Gates, Freshness TTL & Risk Bounds</span>
        </div>
        <span className="text-[11px] text-slate-400 font-mono">
          Fail-closed gates apply immediately on next live scan
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-[11px] text-[#D4AF37] font-medium block">Max Price Ceiling ($)</span>
          <input
            data-testid="gate-max-price-input"
            type="number"
            min={0.01}
            max={1000}
            step={0.05}
            value={draft.maxPriceUsd}
            onChange={(e) =>
              setDraft({ ...draft, maxPriceUsd: Math.max(0.01, Number(e.target.value) || 1.0) })
            }
            className="w-full bg-[#0B0D10] border border-[#D4AF37]/60 px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">TTL (Minutes)</span>
          <input
            type="number"
            min={2}
            max={60}
            value={draft.ttlMinutes}
            onChange={(e) => setDraft({ ...draft, ttlMinutes: Number(e.target.value) || 15 })}
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Min Liquidity ($K)</span>
          <input
            type="number"
            min={50}
            max={50000}
            value={Math.round(draft.minLiquidityUsd / 1000)}
            onChange={(e) =>
              setDraft({ ...draft, minLiquidityUsd: Math.max(50, Number(e.target.value) || 250) * 1000 })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Min MCap ($M)</span>
          <input
            type="number"
            min={0.5}
            step={0.5}
            max={200}
            value={Number((draft.minMarketCapUsd / 1_000_000).toFixed(1))}
            onChange={(e) =>
              setDraft({
                ...draft,
                minMarketCapUsd: Math.max(0.5, Number(e.target.value) || 2) * 1_000_000,
              })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Max MCap ($M)</span>
          <input
            type="number"
            min={5}
            max={5000}
            value={Math.round(draft.maxMarketCapUsd / 1_000_000)}
            onChange={(e) =>
              setDraft({
                ...draft,
                maxMarketCapUsd: Math.max(5, Number(e.target.value) || 150) * 1_000_000,
              })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Max Buy/Sell Tax (%)</span>
          <input
            type="number"
            min={0}
            max={25}
            step={0.5}
            value={draft.maxTaxPct}
            onChange={(e) =>
              setDraft({ ...draft, maxTaxPct: Math.max(0, Number(e.target.value) || 5) })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Max FDV/MCap (x)</span>
          <input
            type="number"
            min={1}
            max={50}
            step={0.5}
            value={draft.maxFdvToMcapRatio}
            onChange={(e) =>
              setDraft({ ...draft, maxFdvToMcapRatio: Math.max(1, Number(e.target.value) || 4.5) })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Max Divergence (%)</span>
          <input
            type="number"
            min={1}
            max={50}
            value={draft.maxSourceDivergencePct}
            onChange={(e) =>
              setDraft({ ...draft, maxSourceDivergencePct: Number(e.target.value) || 5 })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Min Vol/Liq (x)</span>
          <input
            type="number"
            min={0.01}
            max={5}
            step={0.02}
            value={draft.minVlvRatio}
            onChange={(e) =>
              setDraft({ ...draft, minVlvRatio: Math.max(0.01, Number(e.target.value) || 0.12) })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400 block">Fallback Stop (%)</span>
          <input
            type="number"
            min={5}
            max={40}
            value={Math.round(draft.stopLossPct * 100)}
            onChange={(e) =>
              setDraft({ ...draft, stopLossPct: (Number(e.target.value) || 12) / 100 })
            }
            className="w-full bg-[#0B0D10] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() =>
            setDraft({
              ...draft,
              maxPriceUsd: 1.0,
              minLiquidityUsd: 250_000,
              minMarketCapUsd: 2_000_000,
              maxMarketCapUsd: 150_000_000,
              maxTaxPct: 5.0,
              maxSourceDivergencePct: 5.0,
              maxFdvToMcapRatio: 4.5,
            })
          }
          className="px-3 py-1.5 bg-[#0B0D10] hover:bg-[#1A2029] text-slate-300 border border-[#2E3746] text-xs font-mono cursor-pointer"
        >
          Reset to Sub-$1.00 Sniper Defaults
        </button>

        <button
          type="submit"
          disabled={isScanning}
          className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c5a02f] disabled:opacity-50 text-black font-semibold text-xs transition-colors cursor-pointer"
        >
          {isScanning ? 'Running Live Scan...' : 'Apply Bounds & Run Live Scan'}
        </button>
      </div>
    </form>
  );
};

interface SnapshotProvenanceBannerProps {
  snapshot: GermSnapshot;
  isStale: boolean;
}

export const SnapshotProvenanceBanner: React.FC<SnapshotProvenanceBannerProps> = ({
  snapshot,
  isStale,
}) => {
  const [expanded, setExpanded] = useState(false);

  const statusColor = isStale
    ? 'text-amber-400'
    : snapshot.status === 'QUALIFIED'
      ? 'text-emerald-400'
      : snapshot.status === 'WATCH'
        ? 'text-amber-400'
        : 'text-red-400';

  const targetsText = snapshot.tradePlan.targetPrices
    .map((t, idx) => `${t.label || `TP${idx + 1}`} ${formatPriceUsd(t.priceUsd)}`)
    .join(' · ');

  const vol = snapshot.quantBreakdown.volatility;
  const reg = snapshot.quantBreakdown.regression;

  return (
    <div className="bg-[#0B0D10] border border-b-0 border-[#232A35] px-4 py-2.5 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px] text-slate-300">
          <span className={`font-semibold ${statusColor}`}>
            {isStale
              ? 'STALE'
              : snapshot.rank
                ? `RANK #${snapshot.rank} · QUALIFIED`
                : snapshot.status}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            Composite <strong className="text-white">{snapshot.compositeScore}/100</strong> (Q{snapshot.quantScore} / Qual {snapshot.qualScore})
          </span>
          {vol && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                σ({vol.horizonHours}h): <strong className="text-[#D4AF37]">{vol.scaledVolatilityPct.toFixed(1)}%</strong>
              </span>
            </>
          )}
          {reg && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                OLS:{' '}
                <strong
                  className={
                    reg.slopeDirection === 'BULLISH_TREND' || reg.slopeDirection === 'BULLISH_COIL'
                      ? 'text-emerald-400'
                      : reg.slopeDirection === 'DOWNTREND'
                        ? 'text-red-400'
                        : 'text-slate-300'
                  }
                >
                  {reg.slopeDirection.replace('_', ' ')}
                </strong>{' '}
                (R² {reg.rSquared.toFixed(2)})
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            SL -{(snapshot.tradePlan.stopLossPct * 100).toFixed(1)}% ({formatPriceUsd(snapshot.tradePlan.stopLossPrice)})
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-emerald-400">{targetsText}</span>
        </div>

        <button
          onClick={() => setExpanded((v) => !v)}
          className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 font-mono cursor-pointer shrink-0"
        >
          <span>Provenance & Gates</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {(snapshot.disqualificationReasons.length > 0 || snapshot.antiFloodFlags.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-amber-300">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            {[...snapshot.disqualificationReasons, ...snapshot.antiFloodFlags].join(' · ')}
          </span>
        </div>
      )}

      {expanded && (
        <div className="pt-2 border-t border-[#1E242E] grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px] font-mono tabular-nums">
          <div className="space-y-1">
            <div className="text-slate-400 font-sans font-medium">
              Quantitative Sub-Scores & Volatility Structure
            </div>
            <div className="text-slate-300 space-y-0.5">
              <div>Liquidity Depth (25%): {snapshot.quantBreakdown.liquidityDepthScore}/100</div>
              <div>
                Vol/Liq & Accumulation (30%): {snapshot.quantBreakdown.accumulationMomentumScore}/100 (VLV{' '}
                {snapshot.quantBreakdown.volumeToLiquidityRatio.toFixed(2)}x)
              </div>
              <div>
                Valuation Asymmetry (20%): {snapshot.quantBreakdown.valuationAsymmetryScore}/100 (FDV/MC{' '}
                {snapshot.quantBreakdown.fdvToMcapRatio.toFixed(2)}x)
              </div>
              <div>
                Compression vs Overextension (25%): {snapshot.quantBreakdown.compressionStructureScore}/100
                {snapshot.quantBreakdown.overextensionPenalty > 0
                  ? ` (-${snapshot.quantBreakdown.overextensionPenalty} penalty)`
                  : ''}
              </div>
              {vol && (
                <div className="text-slate-400 pt-1">
                  Log-Return σ ({vol.candleSource}, {vol.sampleCount} pts): 1h {(vol.barLogStdDev * 100).toFixed(2)}% · {vol.horizonHours}h Fat-Tail {vol.scaledVolatilityPct.toFixed(2)}% · SL Mode: {snapshot.tradePlan.stopLossMethod || 'MAX_STOP_CAP'}
                </div>
              )}
              {reg && (
                <div className="text-slate-400">
                  OLS Log-Price Channel ({reg.sampleCount} pts): β={reg.slopeBeta.toFixed(5)} · R²={reg.rSquared.toFixed(3)} · Band {reg.lowerBandPrice ? formatPriceUsd(reg.lowerBandPrice) : 'N/A'} → {reg.upperBandPrice ? formatPriceUsd(reg.upperBandPrice) : 'N/A'}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-slate-400 font-sans font-medium">
              Per-Field Source Provenance ({snapshot.dexId} · {snapshot.symbol}/{snapshot.quoteSymbol})
            </div>
            <div className="space-y-0.5 text-slate-300">
              {(Object.entries(snapshot.provenance) as [string, FieldProvenance][]).map(([field, prov]) => (
                <div key={field} className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">{field}</span>
                  <span>
                    {prov.source} · HTTP {prov.httpStatus} ·{' '}
                    <span className={prov.verified ? 'text-emerald-400' : 'text-amber-400'}>
                      {prov.verified ? 'Verified' : 'Unverified'}
                    </span>
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 text-slate-500 pt-1">
                <span>Fetched / Expires UTC</span>
                <span>
                  {snapshot.fetchedAt.slice(11, 19)} → {snapshot.expiresAt.slice(11, 19)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
