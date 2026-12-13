import React, { useState } from 'react';
import { GoldenGerm } from '../types';
import { AlertDelivery, DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig } from '../engine/scanTypes';
import { formatPriceUsd, isSnapshotStale } from '../engine/quantEngine';
import { buildCleanTelegramSniperRecord, UNVERIFIED_LABEL } from '../engine/groundedNarrative';
import { copyToClipboardSafe } from '../utils/clipboard';
import {
  Send,
  Copy,
  Check,
  X,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Zap,
  CheckCircle2,
} from 'lucide-react';

interface TLDRBroadcastProps {
  topGem?: GoldenGerm | null;
  snapshot?: GermSnapshot | null;
  scanConfig?: ScanConfig;
  recentDeliveries?: AlertDelivery[];
  onDispatchTelegram?: (snapshot: GermSnapshot) => Promise<AlertDelivery | null>;
  onExecuteOnBitget?: (snapshot: GermSnapshot, clientOid: string) => void;
  onClose?: () => void;
}

export const TLDRBroadcast: React.FC<TLDRBroadcastProps> = ({
  topGem,
  snapshot: snapshotProp,
  scanConfig = DEFAULT_SCAN_CONFIG,
  recentDeliveries = [],
  onDispatchTelegram,
  onExecuteOnBitget,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<AlertDelivery | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const snapshot = snapshotProp ?? topGem?.live_snapshot ?? null;

  if (!snapshot) {
    return null;
  }

  const stale = isSnapshotStale(snapshot);
  const browserOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const cleanRecord = buildCleanTelegramSniperRecord(snapshot, scanConfig, browserOrigin);
  const telegramBroadcastText = cleanRecord.text;

  const vol = snapshot.quantBreakdown.volatility;
  const reg = snapshot.quantBreakdown.regression;

  const copyBroadcast = async () => {
    await copyToClipboardSafe(telegramBroadcastText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDispatch = async () => {
    if (!onDispatchTelegram) return;
    setDispatching(true);
    setDispatchError(null);
    try {
      const res = await onDispatchTelegram(snapshot);
      if (res) {
        setDispatchResult(res);
      }
    } catch (err: any) {
      setDispatchError(err instanceof Error ? err.message : 'Telegram dispatch failed.');
    } finally {
      setDispatching(false);
    }
  };

  const statusTone =
    stale
      ? 'text-amber-400'
      : snapshot.status === 'QUALIFIED'
        ? 'text-emerald-400'
        : snapshot.status === 'WATCH'
          ? 'text-amber-400'
          : 'text-red-400';

  const statusLabel = stale ? 'STALE (TTL EXPIRED)' : snapshot.status;
  const isLiveExecutionEnabled = false;
  const canExecute = isLiveExecutionEnabled && !stale && snapshot.status === 'QUALIFIED';

  return (
    <section className="bg-[#11151C] border border-[#232A35] p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#232A35] pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
            <span className="text-[#D4AF37] font-semibold">
              {snapshot.rank ? `Rank #${snapshot.rank}` : snapshot.status}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${statusTone}`}>{statusLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Run {snapshot.runId}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {snapshot.fetchedAt.replace('T', ' ').slice(0, 19)} UTC
            </span>
          </div>
          <h3 className="text-base font-semibold text-white tracking-tight">
            Clean Telegram Sniper Record — ${snapshot.symbol} ({snapshot.chain})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            id="btn-copy-tldr"
            onClick={copyBroadcast}
            className="px-3.5 py-2 bg-[#1A2029] hover:bg-[#232A35] text-white font-medium text-xs border border-[#2E3746] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />}
            <span>{copied ? 'Copied Record' : 'Copy Telegram Record'}</span>
          </button>

          {onExecuteOnBitget && (
            <button
              id="btn-open-bitget-sniper-from-tg"
              onClick={() => onExecuteOnBitget(snapshot, cleanRecord.clientOid)}
              disabled={!canExecute}
              title={canExecute ? undefined : 'Live execution is disabled until a trusted server-side risk and execution service is configured.'}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{canExecute ? 'Execute on Bitget' : 'Live orders disabled'}</span>
            </button>
          )}

          {onDispatchTelegram && (
            <button
              id="btn-dispatch-telegram"
              onClick={handleDispatch}
              disabled={dispatching || stale || snapshot.status === 'DISQUALIFIED' || snapshot.status === 'CONFLICTED'}
              className="px-3.5 py-2 bg-[#D4AF37] hover:bg-[#c5a02f] disabled:opacity-45 disabled:cursor-not-allowed text-black font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{dispatching ? 'Dispatching...' : 'Send to Telegram Bot'}</span>
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close Telegram broadcast panel"
              className="p-2 text-slate-400 hover:text-white border border-transparent hover:border-[#2E3746] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Guardrail or Dispatch Status Notice */}
      {stale && (
        <div className="p-3 bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Snapshot TTL expired at <strong className="font-mono tabular-nums">{snapshot.expiresAt}</strong>. Telegram dispatch and Bitget execution are locked until a fresh scan runs.
          </span>
        </div>
      )}

      {!snapshot.groundedNarrative.validationPassed && snapshot.groundedNarrative.strippedClaims.length > 0 && (
        <div className="p-3 bg-[#090B0E] border border-amber-500/30 text-xs text-amber-200 space-y-1">
          <div className="font-semibold text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Anti-Hallucination Guardrail Enforced</span>
          </div>
          <p className="text-slate-400">
            Sanitized {snapshot.groundedNarrative.strippedClaims.length} unverified fragment(s) and locked record strictly to verified snapshot telemetry.
          </p>
        </div>
      )}

      {dispatchResult && (
        <div className="p-3 bg-[#090B0E] border border-[#232A35] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Delivery Status: <strong className="font-mono text-[#D4AF37]">{dispatchResult.deliveryStatus}</strong>
              {dispatchResult.errorMessage ? ` — ${dispatchResult.errorMessage}` : ''}
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            Dedup: {dispatchResult.dedupKey}
          </span>
        </div>
      )}

      {dispatchError && (
        <div className="p-3 bg-red-950/30 border border-red-500/40 text-xs text-red-200">
          {dispatchError}
        </div>
      )}

      {/* Exact Clean 6-Line Telegram Record Payload */}
      <div className="bg-[#090B0E] border border-[#232A35] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span>Verified Outbound Telegram Payload (Zero Hallucination)</span>
          <span className="tabular-nums">clientOid: {cleanRecord.clientOid}</span>
        </div>
        <pre
          data-testid="clean-telegram-record"
          className="text-xs font-mono tabular-nums text-slate-100 whitespace-pre-wrap break-all leading-relaxed select-all"
        >
          {telegramBroadcastText}
        </pre>
      </div>

      {/* Compact Grounded Quantitative & Qualitative Audit Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
        <div className="bg-[#090B0E] border border-[#232A35] p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-sans">Volatility & OLS Structure</div>
          <div className="text-slate-200">
            σ(24h): <strong className="text-white">{vol ? `${vol.scaledVolatilityPct.toFixed(1)}%` : 'N/A'}</strong>
            {vol && <span className="text-slate-500"> ({vol.sampleCount} bars)</span>}
          </div>
          <div className="text-slate-300">
            Slope: <strong className="text-[#D4AF37]">{reg?.verified ? reg.slopeDirection : 'UNVERIFIED'}</strong>
            {reg?.verified ? ` · R² ${reg.rSquared.toFixed(2)}` : ''}
          </div>
        </div>

        <div className="bg-[#090B0E] border border-[#232A35] p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-sans">Structural SL & Tiered TPs</div>
          <div className="text-red-400">
            SL {formatPriceUsd(snapshot.tradePlan.stopLossPrice)} (-{(snapshot.tradePlan.stopLossPct * 100).toFixed(1)}%)
          </div>
          <div className="text-emerald-400">
            {snapshot.tradePlan.targetPrices
              .map((t, i) => `${t.label || `TP${i + 1}`} ${formatPriceUsd(t.priceUsd)}`)
              .join(' · ')}
          </div>
        </div>

        <div className="bg-[#090B0E] border border-[#232A35] p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-sans">Verified Catalysts & Supply</div>
          <div className="text-slate-300 truncate">
            Catalysts:{' '}
            {snapshot.groundedNarrative.verifiedCatalysts[0]?.claim || UNVERIFIED_LABEL}
          </div>
          <div className="text-slate-400">
            Top-10: {snapshot.holderConcentrationPct !== null ? `${snapshot.holderConcentrationPct.toFixed(1)}%` : UNVERIFIED_LABEL}
            {' · '}Unlocks: {snapshot.unlockRiskScore !== null ? `${snapshot.unlockRiskScore}/100` : UNVERIFIED_LABEL}
          </div>
        </div>
      </div>

      {/* Recent Alert Deliveries Audit Strip */}
      {recentDeliveries.length > 0 && (
        <div className="border-t border-[#232A35] pt-3 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-400">
            Recent Deduplicated Alert Deliveries ({recentDeliveries.length})
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {recentDeliveries.slice(0, 4).map((d) => (
              <div
                key={d.alertId}
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400 bg-[#090B0E] px-2.5 py-1.5 border border-[#1E242E]"
              >
                <span>
                  ${d.symbol} · {d.tier} · {d.channel} ·{' '}
                  <strong
                    className={
                      d.deliveryStatus === 'SENT'
                        ? 'text-emerald-400'
                        : d.deliveryStatus === 'SKIPPED_DUPLICATE'
                          ? 'text-amber-400'
                          : d.deliveryStatus === 'DRY_RUN'
                            ? 'text-sky-400'
                            : 'text-red-400'
                    }
                  >
                    {d.deliveryStatus}
                  </strong>
                </span>
                <span className="text-slate-500">
                  SHA {d.payloadHash.slice(0, 10)} · {d.createdAt.slice(11, 19)} UTC
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-[#232A35] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>Not financial advice. High-risk digital assets. Every metric bound to Run {snapshot.runId}.</span>
        <span className="font-mono">Model: {snapshot.groundedNarrative.modelUsed}</span>
      </div>
    </section>
  );
};
