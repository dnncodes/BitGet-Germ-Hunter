import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SCAN_CONFIG,
  GermSnapshot,
  ScanConfig,
} from '../engine/scanTypes';
import {
  computePositionSizingAndKelly,
  gateSizingOnVolatility,
  formatCompactUsd,
  formatPriceUsd,
  isSnapshotStale,
} from '../engine/quantEngine';
import { buildDeterministicClientOid } from '../engine/groundedNarrative';
import { snapshotToGoldenGerm } from '../engine/snapshotAdapter';
import { bitgetService } from '../utils/bitgetService';
import { killSwitch } from '../utils/killSwitch';
import {
  auth,
  fetchUserCommittedClientOidsFromFirestore,
  fetchUserRiskControlStateFromFirestore,
  getFirebaseIdToken,
} from '../firebase';
import { haptic } from '../utils/hapticFeedback';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
  Zap,
} from 'lucide-react';

export interface BitgetDeepLinkTarget {
  runId?: string;
  tokenId?: string;
  clientOid?: string;
}

interface BitgetQuantSniperConsoleProps {
  snapshots: GermSnapshot[];
  scanConfig?: ScanConfig;
  isRunExpired?: boolean;
  deepLinkTarget?: BitgetDeepLinkTarget | null;
  onClearDeepLink?: () => void;
  totalEquityUsd: number;
  availableUsdtUsd: number;
  isRealAccount: boolean;
}

interface SniperExecutionAttempt {
  id: string;
  clientOid: string;
  symbol: string;
  chain: string;
  mode: 'PRE_FLIGHT_SIM' | 'LIVE_SPOT_V2' | 'AUTO_SNIPE';
  status: 'EXECUTED' | 'SIMULATED' | 'PENDING' | 'BLOCKED' | 'DUPLICATE_BLOCKED';
  positionUsd: number;
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  reason: string;
  timestampUtc: string;
}

const LIVE_EXECUTION_ENABLED = false;

export const BitgetQuantSniperConsole: React.FC<BitgetQuantSniperConsoleProps> = ({
  snapshots,
  scanConfig = DEFAULT_SCAN_CONFIG,
  isRunExpired = false,
  deepLinkTarget = null,
  onClearDeepLink,
  totalEquityUsd,
  availableUsdtUsd,
  isRealAccount,
}) => {
  // Prioritize qualified sub-$1 signals, fallback to full live snapshot stream
  const orderedSnapshots = useMemo(() => {
    const qualified = snapshots.filter((s) => s.status === 'QUALIFIED');
    const rest = snapshots.filter((s) => s.status !== 'QUALIFIED');
    return [...qualified, ...rest];
  }, [snapshots]);

  const [selectedTokenId, setSelectedTokenId] = useState<string>('');
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

  // Execution Mode: Pre-Flight Safe Default vs Explicit Auto-Snipe Arming
  const [executionMode, setExecutionMode] = useState<'PRE_FLIGHT' | 'AUTO_SNIPE_ARMED'>('PRE_FLIGHT');
  const [confirmArmStep, setConfirmArmStep] = useState<boolean>(false);

  // Deterministic Risk & Money Management Inputs
  const [equityOverrideUsd, setEquityOverrideUsd] = useState<number>(() =>
    totalEquityUsd >= 25 ? Number(totalEquityUsd.toFixed(2)) : 5000
  );
  const [maxRiskPct, setMaxRiskPct] = useState<number>(1.5);
  const [winProbability, setWinProbability] = useState<number>(0.48);
  const [kellyKappa, setKellyKappa] = useState<number>(0.25);
  const [useKellyCap, setUseKellyCap] = useState<boolean>(true);
  const [maxPositionUsd, setMaxPositionUsd] = useState<number>(1000);
  const [maxConcurrentExposureUsd, setMaxConcurrentExposureUsd] = useState<number>(2500);
  const [currentOpenExposureUsd, setCurrentOpenExposureUsd] = useState<number>(0);
  const [dailyRealizedPnlUsd, setDailyRealizedPnlUsd] = useState<number>(0);
  const [dailyUnrealizedPnlUsd, setDailyUnrealizedPnlUsd] = useState<number>(0);
  const [maxDailyDrawdownPct, setMaxDailyDrawdownPct] = useState<number>(5.0);

  // Execution state & idempotent clientOid registry (hydrated from Firestore when signed in)
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [executedClientOids, setExecutedClientOids] = useState<Set<string>>(() => new Set());
  const [executionFeed, setExecutionFeed] = useState<SniperExecutionAttempt[]>([]);
  const [killSwitchEngaged, setKillSwitchEngaged] = useState<boolean>(() => killSwitch.isEngaged());
  const [killSwitchReason, setKillSwitchReason] = useState<string>(() => killSwitch.getReason());

  // Subscribe to Kill Switch + hydrate persisted per-user risk_controls & idempotency OIDs from Firestore
  useEffect(() => {
    const unsub = killSwitch.subscribe((active, reason) => {
      setKillSwitchEngaged(active);
      setKillSwitchReason(reason || '');
      if (active) {
        setExecutionMode('PRE_FLIGHT');
        setConfirmArmStep(false);
      }
    });

    const user = auth.currentUser;
    if (user) {
      void killSwitch.syncFromServer();
      fetchUserRiskControlStateFromFirestore(user.uid)
        .then((fsState) => {
          if (!fsState) return;
          if (fsState.dailyRealizedPnlUsd !== 0) setDailyRealizedPnlUsd(fsState.dailyRealizedPnlUsd);
          if (fsState.dailyUnrealizedPnlUsd !== 0) setDailyUnrealizedPnlUsd(fsState.dailyUnrealizedPnlUsd);
          if (fsState.maxDailyDrawdownPct > 0) setMaxDailyDrawdownPct(fsState.maxDailyDrawdownPct);
          if (fsState.killSwitchEngaged) {
            setKillSwitchEngaged(true);
            setKillSwitchReason(fsState.killSwitchReason || 'Server Kill Switch active');
          }
        })
        .catch(() => {});

      fetchUserCommittedClientOidsFromFirestore(user.uid)
        .then((oids) => {
          if (oids.length > 0) {
            setExecutedClientOids((prev) => {
              const next = new Set(prev);
              oids.forEach((o) => next.add(o));
              return next;
            });
          }
        })
        .catch(() => {});
    }

    return unsub;
  }, []);

  // Sync live equity if user connects real account with >= $25 equity
  useEffect(() => {
    if (isRealAccount && totalEquityUsd >= 25) {
      setEquityOverrideUsd(Number(totalEquityUsd.toFixed(2)));
    }
  }, [isRealAccount, totalEquityUsd]);

  // Debounced sync of per-user drawdown state to server + Firestore when signed in
  useEffect(() => {
    if (!auth.currentUser) return;
    const timer = setTimeout(async () => {
      const token = await getFirebaseIdToken();
      if (!token) return;
      fetch('/api/risk/controls', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          equityBaselineUsd: isRealAccount && totalEquityUsd >= 25 ? totalEquityUsd : equityOverrideUsd,
          dailyRealizedPnlUsd,
          dailyUnrealizedPnlUsd,
          maxDailyDrawdownPct,
        }),
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [
    isRealAccount,
    totalEquityUsd,
    equityOverrideUsd,
    dailyRealizedPnlUsd,
    dailyUnrealizedPnlUsd,
    maxDailyDrawdownPct,
  ]);

  // Hydrate target signal from Telegram deep link (`snipeRunId`, `tokenId`, `clientOid`)
  useEffect(() => {
    if (deepLinkTarget?.tokenId) {
      const exact = orderedSnapshots.find(
        (s) =>
          s.tokenId === deepLinkTarget.tokenId &&
          (!deepLinkTarget.runId || s.runId === deepLinkTarget.runId)
      );
      const fallbackToken = orderedSnapshots.find((s) => s.tokenId === deepLinkTarget.tokenId);
      const matched = exact || fallbackToken;

      if (matched) {
        setSelectedTokenId(matched.tokenId);
        if (deepLinkTarget.runId && matched.runId !== deepLinkTarget.runId) {
          setDeepLinkNotice(
            `Telegram alert run ${deepLinkTarget.runId} was superseded by fresh run ${matched.runId}. Review updated live numbers before confirming.`
          );
        } else {
          setDeepLinkNotice(
            `Hydrated from Telegram deep link (Run ${matched.runId} · clientOid ${deepLinkTarget.clientOid || buildDeterministicClientOid(matched.runId, matched.tokenId)}).`
          );
        }
      } else if (orderedSnapshots.length > 0) {
        setDeepLinkNotice(
          `Requested Telegram signal (${deepLinkTarget.tokenId}) is no longer in the active live universe. Execution blocked until re-verified.`
        );
      }
      return;
    }

    if (!selectedTokenId && orderedSnapshots.length > 0) {
      setSelectedTokenId(orderedSnapshots[0].tokenId);
    }
  }, [deepLinkTarget, orderedSnapshots, selectedTokenId]);

  const activeSnapshot = useMemo(() => {
    if (!orderedSnapshots.length) return null;
    return orderedSnapshots.find((s) => s.tokenId === selectedTokenId) || orderedSnapshots[0];
  }, [orderedSnapshots, selectedTokenId]);

  const effectiveEquity = isRealAccount && totalEquityUsd >= 25 ? totalEquityUsd : equityOverrideUsd;
  const effectiveAvailableUsdt =
    isRealAccount && totalEquityUsd >= 25 ? availableUsdtUsd : equityOverrideUsd;

  const activeClientOid = useMemo(() => {
    if (!activeSnapshot) return '';
    if (
      deepLinkTarget?.clientOid &&
      deepLinkTarget?.tokenId === activeSnapshot.tokenId
    ) {
      return deepLinkTarget.clientOid;
    }
    return buildDeterministicClientOid(activeSnapshot.runId, activeSnapshot.tokenId);
  }, [activeSnapshot, deepLinkTarget]);

  const sizing = useMemo(() => {
    if (!activeSnapshot) return null;
    const tp1Price = activeSnapshot.tradePlan.targetPrices[0]?.priceUsd;
    // Audit v3.2 P0-B: no order size without a verified volatility estimate (N >= 12 bars).
    const volGate = gateSizingOnVolatility(
      activeSnapshot.quantBreakdown.volatility ?? { verified: false, sampleCount: 0 }
    );
    const sized = computePositionSizingAndKelly({
      equityUsd: effectiveEquity,
      availableUsdtUsd: effectiveAvailableUsdt,
      maxRiskPct,
      entryPrice: activeSnapshot.tradePlan.entryPrice,
      stopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
      takeProfit1Price: tp1Price,
      winProbability,
      kellyFractionMultiplier: kellyKappa,
      useKellyCap,
      maxPositionUsd,
      maxConcurrentExposureUsd,
      currentOpenExposureUsd,
      dailyRealizedPnlUsd,
      dailyUnrealizedPnlUsd,
      maxDailyDrawdownPct,
    });
    return volGate.allowed ? sized : { ...sized, finalPositionUsd: 0 };
  }, [
    activeSnapshot,
    effectiveEquity,
    effectiveAvailableUsdt,
    maxRiskPct,
    winProbability,
    kellyKappa,
    useKellyCap,
    maxPositionUsd,
    maxConcurrentExposureUsd,
    currentOpenExposureUsd,
    dailyRealizedPnlUsd,
    dailyUnrealizedPnlUsd,
    maxDailyDrawdownPct,
  ]);

  // Auto-disarm Auto-Snipe immediately whenever daily drawdown circuit breaker trips
  useEffect(() => {
    if (sizing?.circuitBreakerTripped && executionMode === 'AUTO_SNIPE_ARMED') {
      setExecutionMode('PRE_FLIGHT');
      setConfirmArmStep(false);
    }
  }, [sizing?.circuitBreakerTripped, executionMode]);

  const gateVerdict = useMemo(() => {
    const blocks: string[] = [];
    if (!activeSnapshot) {
      blocks.push('No live snapshot selected');
      return { passed: false, blocks };
    }
    const stale = isRunExpired || isSnapshotStale(activeSnapshot);
    if (stale) blocks.push('TTL_EXPIRED: Active snapshot passed freshness window');
    if (activeSnapshot.status !== 'QUALIFIED') {
      blocks.push(
        `${activeSnapshot.status}: ${activeSnapshot.disqualificationReasons[0] || 'Failed hard elimination gates'}`
      );
    }
    if (activeSnapshot.priceUsd <= 0 || activeSnapshot.priceUsd > scanConfig.maxPriceUsd) {
      blocks.push(
        `PRICE_CEILING: ${formatPriceUsd(activeSnapshot.priceUsd)} exceeds $${scanConfig.maxPriceUsd.toFixed(2)}`
      );
    }
    if (killSwitchEngaged) {
      blocks.push(`KILL_SWITCH_ACTIVE: ${killSwitchReason || 'Emergency trading halt engaged'}`);
    }
    if (sizing?.circuitBreakerTripped) {
      blocks.push(
        `DAILY_DRAWDOWN_BREAKER: ${sizing.dailyDrawdownPct.toFixed(2)}% >= ${maxDailyDrawdownPct.toFixed(1)}% limit`
      );
    }
    if (sizing && sizing.finalPositionUsd <= 0 && !sizing.circuitBreakerTripped) {
      blocks.push(`ZERO_POSITION_SIZE: Capped by ${sizing.cappedBy}`);
    }
    return { passed: blocks.length === 0, blocks };
  }, [activeSnapshot, isRunExpired, scanConfig.maxPriceUsd, sizing, maxDailyDrawdownPct, killSwitchEngaged, killSwitchReason]);

  const handleToggleArmAutoSnipe = () => {
    haptic.playTerminalBlip('click');
    if (executionMode === 'AUTO_SNIPE_ARMED') {
      setExecutionMode('PRE_FLIGHT');
      setConfirmArmStep(false);
      return;
    }
    if (!LIVE_EXECUTION_ENABLED || sizing?.circuitBreakerTripped) return;
    if (!confirmArmStep) {
      setConfirmArmStep(true);
      return;
    }
    setExecutionMode('AUTO_SNIPE_ARMED');
    setConfirmArmStep(false);
    haptic.playTerminalBlip('success');
  };

  const handleExecuteSignal = async () => {
    if (!activeSnapshot || !sizing) return;
    const nowUtc = new Date().toISOString();
    const tp1Price = activeSnapshot.tradePlan.targetPrices[0]?.priceUsd ?? activeSnapshot.priceUsd * 2;

    if (!gateVerdict.passed) {
      haptic.playTerminalBlip('fail');
      setExecutionFeed((prev) => [
        {
          id: `attempt_${Date.now()}`,
          clientOid: activeClientOid,
          symbol: activeSnapshot.symbol,
          chain: activeSnapshot.chain,
          mode: executionMode === 'AUTO_SNIPE_ARMED' ? 'AUTO_SNIPE' : 'PRE_FLIGHT_SIM',
          status: 'BLOCKED',
          positionUsd: 0,
          entryPrice: activeSnapshot.tradePlan.entryPrice,
          stopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
          tp1Price,
          reason: gateVerdict.blocks.join(' · '),
          timestampUtc: nowUtc,
        },
        ...prev.slice(0, 14),
      ]);
      return;
    }

    if (executedClientOids.has(activeClientOid)) {
      haptic.playTerminalBlip('fail');
      setExecutionFeed((prev) => [
        {
          id: `attempt_${Date.now()}`,
          clientOid: activeClientOid,
          symbol: activeSnapshot.symbol,
          chain: activeSnapshot.chain,
          mode: executionMode === 'AUTO_SNIPE_ARMED' ? 'AUTO_SNIPE' : 'PRE_FLIGHT_SIM',
          status: 'DUPLICATE_BLOCKED',
          positionUsd: sizing.finalPositionUsd,
          entryPrice: activeSnapshot.tradePlan.entryPrice,
          stopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
          tp1Price,
          reason: `Idempotency guard blocked replay of clientOid ${activeClientOid}`,
          timestampUtc: nowUtc,
        },
        ...prev.slice(0, 14),
      ]);
      return;
    }

    setIsExecuting(true);
    haptic.playTerminalBlip('click');

    try {
      const bitgetListed = activeSnapshot.verifiedExchangeListings.includes('Bitget');
      const liveAttempt = LIVE_EXECUTION_ENABLED && isRealAccount && executionMode === 'AUTO_SNIPE_ARMED' && bitgetListed;

      if (liveAttempt) {
        const res = await bitgetService.executeSnipe({
          gem: snapshotToGoldenGerm(activeSnapshot),
          orderType: 'market',
          customUsdAmount: sizing.finalPositionUsd,
          customStopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
          customTakeProfitPrice: tp1Price,
          customTakeProfit2Price: activeSnapshot.tradePlan.targetPrices[1]?.priceUsd,
          triggerReason: `Quant Sniper ${activeSnapshot.runId} (${activeClientOid})`,
          clientOid: activeClientOid,
          runId: activeSnapshot.runId,
          tokenId: activeSnapshot.tokenId,
        });

        setExecutedClientOids((prev) => new Set(prev).add(activeClientOid));
        if (res.success) {
          setCurrentOpenExposureUsd((prev) => Number((prev + sizing.finalPositionUsd).toFixed(2)));
        }
        setExecutionFeed((prev) => [
          {
            id: `attempt_${Date.now()}`,
            clientOid: activeClientOid,
            symbol: activeSnapshot.symbol,
            chain: activeSnapshot.chain,
            mode: 'LIVE_SPOT_V2',
            status: res.success ? 'PENDING' : 'BLOCKED',
            positionUsd: sizing.finalPositionUsd,
            entryPrice: activeSnapshot.tradePlan.entryPrice,
            stopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
            tp1Price,
            reason: res.success
              ? `Bitget accepted the order request; fill status is unconfirmed. Reconcile ${res.order?.id || activeClientOid} before taking further action.`
              : res.error || 'Bitget V2 rejected live order',
            timestampUtc: nowUtc,
          },
          ...prev.slice(0, 14),
        ]);
        haptic.playTerminalBlip(res.success ? 'success' : 'fail');
      } else {
        // Pre-Flight verified simulation (safe default)
        setExecutedClientOids((prev) => new Set(prev).add(activeClientOid));
        setCurrentOpenExposureUsd((prev) => Number((prev + sizing.finalPositionUsd).toFixed(2)));
        setExecutionFeed((prev) => [
          {
            id: `attempt_${Date.now()}`,
            clientOid: activeClientOid,
            symbol: activeSnapshot.symbol,
            chain: activeSnapshot.chain,
            mode: 'PRE_FLIGHT_SIM',
            status: 'SIMULATED',
            positionUsd: sizing.finalPositionUsd,
            entryPrice: activeSnapshot.tradePlan.entryPrice,
            stopLossPrice: activeSnapshot.tradePlan.stopLossPrice,
            tp1Price,
            reason: bitgetListed
              ? `Pre-Flight verified order logged (capped by ${sizing.cappedBy}; arm Auto-Snipe + live Bitget API for live routing)`
              : `Pre-Flight verified plan logged (${activeSnapshot.symbol} is DEX-only; not listed on Bitget Spot V2)`,
            timestampUtc: nowUtc,
          },
          ...prev.slice(0, 14),
        ]);
        haptic.playTerminalBlip('success');
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const vol = activeSnapshot?.quantBreakdown.volatility;
  const reg = activeSnapshot?.quantBreakdown.regression;

  return (
    <section
      data-testid="bitget-quant-sniper-console"
      className="bg-[#11151C] border border-[#232A35] p-5 space-y-5"
    >
      {/* Top Bar: Mode Posture & Circuit Breaker */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#232A35] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
            <span className="text-[#D4AF37] font-semibold">Bitget V2 Quant Sniper Console</span>
            <span aria-hidden="true">·</span>
            <span>Price Ceiling &lt;= ${scanConfig.maxPriceUsd.toFixed(2)}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                sizing?.circuitBreakerTripped
                  ? 'text-red-400 font-semibold'
                  : executionMode === 'AUTO_SNIPE_ARMED'
                    ? 'text-emerald-400 font-semibold'
                    : 'text-amber-400 font-semibold'
              }
            >
              {sizing?.circuitBreakerTripped
                ? 'HALTED · DAILY DRAWDOWN BREAKER'
                : executionMode === 'AUTO_SNIPE_ARMED'
                  ? 'ARMED · AUTO-SNIPE ACTIVE'
                  : 'PRE-FLIGHT DEFAULT (SAFE)'}
            </span>
          </div>
          <h3 className="text-base font-semibold text-white tracking-tight">
            Deterministic Risk Sizing, Fractional Kelly Cap &amp; Fail-Closed Execution
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {confirmArmStep && executionMode === 'PRE_FLIGHT' ? (
            <div className="flex items-center gap-2 bg-amber-950/40 border border-amber-500/40 px-3 py-1.5 text-xs">
              <span className="text-amber-200">Confirm live Auto-Snipe arming?</span>
              <button
                type="button"
                id="btn-confirm-arm-autosnipe"
                onClick={handleToggleArmAutoSnipe}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Confirm Arm
              </button>
              <button
                type="button"
                onClick={() => setConfirmArmStep(false)}
                className="px-2 py-1 text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              id="btn-toggle-autosnipe"
              onClick={handleToggleArmAutoSnipe}
              disabled={(!LIVE_EXECUTION_ENABLED && executionMode !== 'AUTO_SNIPE_ARMED') || Boolean(sizing?.circuitBreakerTripped)}
              title={LIVE_EXECUTION_ENABLED ? undefined : 'Live execution is disabled until a trusted server-side risk and execution service is configured.'}
              className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                executionMode === 'AUTO_SNIPE_ARMED'
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'bg-[#1A2029] hover:bg-[#232A35] text-white border border-[#2E3746]'
              }`}
            >
              {executionMode === 'AUTO_SNIPE_ARMED' ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Disarm Auto-Snipe</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{LIVE_EXECUTION_ENABLED ? 'Arm Auto-Snipe' : 'Live Auto-Snipe disabled'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Telegram Deep-Link Hydration Banner */}
      {deepLinkNotice && (
        <div className="p-3 bg-[#090B0E] border border-[#D4AF37]/50 text-xs text-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="font-mono">{deepLinkNotice}</span>
          </div>
          {onClearDeepLink && (
            <button
              type="button"
              onClick={() => {
                setDeepLinkNotice(null);
                onClearDeepLink();
              }}
              className="text-slate-400 hover:text-white text-[11px] shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Daily Drawdown Circuit Breaker Halted Banner */}
      {sizing?.circuitBreakerTripped && (
        <div
          data-testid="drawdown-breaker-banner"
          className="p-3.5 bg-red-950/35 border border-red-500/50 text-xs text-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              <strong>Daily Drawdown Circuit Breaker Tripped:</strong> Realized + unrealized loss (
              <span className="font-mono tabular-nums">-{sizing.dailyDrawdownPct.toFixed(2)}%</span>) reached the{' '}
              <span className="font-mono tabular-nums">{maxDailyDrawdownPct.toFixed(1)}%</span> daily halt ceiling. All automated and pre-flight snipes are locked.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDailyRealizedPnlUsd(0);
              setDailyUnrealizedPnlUsd(0);
            }}
            className="px-3 py-1.5 bg-[#090B0E] border border-red-500/40 text-red-200 hover:text-white text-[11px] font-medium shrink-0 cursor-pointer"
          >
            Reset Daily PnL Counter
          </button>
        </div>
      )}

      {/* Live Signal Selector + Quant Telemetry */}
      {!activeSnapshot ? (
        <div className="p-6 bg-[#090B0E] border border-[#232A35] text-center text-xs text-slate-400">
          Waiting for live multi-chain scan snapshots. Run a live scan from the header to hydrate sub-$1.00 signals.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left Column: Signal Selector & Statistical Formulas (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            <div className="bg-[#090B0E] border border-[#232A35] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label
                  htmlFor="bitget-sniper-signal-select"
                  className="text-xs font-medium text-slate-300"
                >
                  Active Live Scan Signal ({orderedSnapshots.filter((s) => s.status === 'QUALIFIED').length} Qualified)
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  Run {activeSnapshot.runId} · clientOid {activeClientOid}
                </span>
              </div>

              <select
                id="bitget-sniper-signal-select"
                value={activeSnapshot.tokenId}
                onChange={(e) => setSelectedTokenId(e.target.value)}
                className="w-full bg-[#11151C] border border-[#2E3746] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {orderedSnapshots.map((s) => (
                  <option key={s.id} value={s.tokenId}>
                    {s.rank ? `#${s.rank} ` : `[${s.status}] `}${s.symbol} ({s.chain}) — {formatPriceUsd(s.priceUsd)} · Score {s.compositeScore}/100
                    {s.verifiedExchangeListings.includes('Bitget') ? ' · Bitget Spot' : ' · DEX'}
                  </option>
                ))}
              </select>

              {/* Gate Verdict */}
              <div
                className={`p-3 border text-xs flex items-start gap-2 ${
                  gateVerdict.passed
                    ? 'bg-emerald-950/20 border-emerald-500/35 text-emerald-200'
                    : 'bg-red-950/25 border-red-500/40 text-red-200'
                }`}
              >
                {gateVerdict.passed ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 font-mono tabular-nums">
                  <div className="font-semibold">
                    {gateVerdict.passed
                      ? `HARD GATES: PASS · $${activeSnapshot.symbol} <= $${scanConfig.maxPriceUsd.toFixed(2)} · Liq ${formatCompactUsd(activeSnapshot.liquidityUsd)} · MCap ${formatCompactUsd(activeSnapshot.marketCapUsd)}`
                      : `EXECUTION BLOCKED (FAIL-CLOSED)`}
                  </div>
                  {!gateVerdict.passed && (
                    <div className="text-[11px] text-red-300">{gateVerdict.blocks.join(' · ')}</div>
                  )}
                </div>
              </div>

              {/* Statistical & OLS Regression Readout */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs font-mono tabular-nums">
                <div className="border border-[#232A35] bg-[#11151C] p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 font-sans">Log-Return Volatility (σ)</div>
                  <div className="text-sm font-semibold text-white">
                    {vol?.verified ? `${vol.scaledVolatilityPct.toFixed(2)}%` : 'UNVERIFIED'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    s = {vol ? (vol.barLogStdDev * 100).toFixed(2) : '0'}%/h · N={vol?.sampleCount ?? 0} · {vol?.fatTailMultiplier ?? 1.25}x tail
                  </div>
                </div>

                <div className="border border-[#232A35] bg-[#11151C] p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 font-sans">OLS Regression (ln P)</div>
                  <div className="text-sm font-semibold text-[#D4AF37]">
                    {reg?.verified ? reg.slopeDirection : 'UNVERIFIED'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    β {reg?.verified ? `${reg.slopePctPerBar >= 0 ? '+' : ''}${reg.slopePctPerBar.toFixed(2)}%/h` : 'N/A'} · σₑ {reg?.verified ? reg.residualStdError.toFixed(4) : 'N/A'}
                  </div>
                </div>

                <div className="border border-[#232A35] bg-[#11151C] p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 font-sans">Structural SL &amp; Tiered TPs</div>
                  <div className="text-xs font-semibold text-red-400">
                    SL {formatPriceUsd(activeSnapshot.tradePlan.stopLossPrice)} (-{(activeSnapshot.tradePlan.stopLossPct * 100).toFixed(1)}%)
                  </div>
                  <div className="text-[11px] text-emerald-400">
                    {activeSnapshot.tradePlan.targetPrices
                      .map((t, i) => `${t.label || `TP${i + 1}`} ${formatPriceUsd(t.priceUsd)}`)
                      .join(' · ')}
                  </div>
                </div>
              </div>
            </div>

            {/* Money Management & Kelly Input Controls */}
            <div className="bg-[#090B0E] border border-[#232A35] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#232A35] pb-2">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Position Sizing, Fractional Kelly &amp; Drawdown Limits</span>
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useKellyCap}
                    onChange={(e) => setUseKellyCap(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  <span>Enforce Fractional Kelly Cap</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Equity USD</span>
                  <input
                    type="number"
                    min={10}
                    step={50}
                    value={effectiveEquity}
                    disabled={isRealAccount && totalEquityUsd >= 25}
                    onChange={(e) => setEquityOverrideUsd(Math.max(10, Number(e.target.value) || 0))}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37] disabled:opacity-60"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Max Risk / Trade (%)</span>
                  <input
                    type="number"
                    min={0.25}
                    max={5}
                    step={0.25}
                    value={maxRiskPct}
                    onChange={(e) => setMaxRiskPct(Number(e.target.value) || 1.5)}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Win Prob p (0–1)</span>
                  <input
                    type="number"
                    min={0.1}
                    max={0.9}
                    step={0.02}
                    value={winProbability}
                    onChange={(e) => setWinProbability(Number(e.target.value) || 0.48)}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Kelly κ (Default 0.25)</span>
                  <input
                    type="number"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={kellyKappa}
                    onChange={(e) => setKellyKappa(Number(e.target.value) || 0.25)}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Max Position ($ USD)</span>
                  <input
                    type="number"
                    min={10}
                    step={50}
                    value={maxPositionUsd}
                    onChange={(e) => setMaxPositionUsd(Math.max(10, Number(e.target.value) || 1000))}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Max Exposure ($ USD)</span>
                  <input
                    type="number"
                    min={50}
                    step={100}
                    value={maxConcurrentExposureUsd}
                    onChange={(e) =>
                      setMaxConcurrentExposureUsd(Math.max(50, Number(e.target.value) || 2500))
                    }
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Daily Net PnL ($ USD)</span>
                  <input
                    type="number"
                    step={25}
                    value={dailyRealizedPnlUsd}
                    onChange={(e) => setDailyRealizedPnlUsd(Number(e.target.value) || 0)}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Daily DD Halt (%)</span>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    step={0.5}
                    value={maxDailyDrawdownPct}
                    onChange={(e) => setMaxDailyDrawdownPct(Number(e.target.value) || 5)}
                    className="w-full bg-[#11151C] border border-[#2E3746] px-2.5 py-1.5 text-white font-mono tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Computed Order Ticket & Execution Audit (5 cols) */}
          <div className="xl:col-span-5 flex flex-col justify-between bg-[#090B0E] border border-[#232A35] p-4 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#232A35] pb-2">
                <span className="text-xs font-semibold text-white">
                  Computed Sniper Order Ticket
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {activeSnapshot.verifiedExchangeListings.includes('Bitget')
                    ? `${activeSnapshot.symbol}USDT · Bitget Spot V2`
                    : `${activeSnapshot.symbol} · DEX Only`}
                </span>
              </div>

              {sizing && (
                <div className="space-y-2 text-xs font-mono tabular-nums">
                  <div className="flex justify-between text-slate-300">
                    <span>Risk Budget (Equity × {maxRiskPct}%)</span>
                    <span className="text-white">${sizing.riskUsd.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Stop Distance (d_stop)</span>
                    <span className="text-red-400">{(sizing.stopDistanceFrac * 100).toFixed(2)}%</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Risk-Bounded Position (Risk / d_stop)</span>
                    <span className="text-white">${sizing.riskBoundedPositionUsd.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Full Kelly f* (b={sizing.payoffRatioB.toFixed(2)})</span>
                    <span className={sizing.kellyFullFraction > 0 ? 'text-emerald-400' : 'text-amber-400'}>
                      {(sizing.kellyFullFraction * 100).toFixed(2)}%
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Fractional Kelly Cap (κ={kellyKappa})</span>
                    <span className="text-[#D4AF37]">
                      {(sizing.kellySafeFraction * 100).toFixed(2)}% (${sizing.kellyCappedPositionUsd.toFixed(2)})
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Exposure Headroom · Daily DD</span>
                    <span>
                      ${sizing.remainingExposureHeadroomUsd.toFixed(0)} ·{' '}
                      <span className={sizing.circuitBreakerTripped ? 'text-red-400' : 'text-emerald-400'}>
                        -{sizing.dailyDrawdownPct.toFixed(2)}% / -{maxDailyDrawdownPct.toFixed(1)}%
                      </span>
                    </span>
                  </div>

                  <div className="pt-2.5 mt-2 border-t border-[#232A35] flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-400 font-sans">Final Bounded Order Size</div>
                      <div className="text-lg font-semibold text-white">
                        ${sizing.finalPositionUsd.toFixed(2)} USDT
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Qty: {sizing.recommendedQty.toLocaleString()} {activeSnapshot.symbol} · Cap: {sizing.cappedBy}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#232A35]">
              <button
                type="button"
                id="btn-execute-quant-snipe"
                onClick={handleExecuteSignal}
                disabled={isExecuting || !gateVerdict.passed}
                className="w-full py-2.5 px-4 bg-[#D4AF37] hover:bg-[#c5a02f] disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {isExecuting
                    ? 'Routing Order...'
                    : LIVE_EXECUTION_ENABLED && executionMode === 'AUTO_SNIPE_ARMED' && isRealAccount
                      ? `Execute Live Bitget Spot V2 Snipe ($${sizing?.finalPositionUsd.toFixed(0) ?? 0})`
                      : `Confirm Pre-Flight Sniper Order ($${sizing?.finalPositionUsd.toFixed(0) ?? 0})`}
                </span>
              </button>

              {executionFeed.length > 0 && (
                <div className="space-y-1.5 pt-1 max-h-36 overflow-y-auto">
                  {executionFeed.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="p-2 bg-[#11151C] border border-[#1E242E] text-[11px] font-mono tabular-nums space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white font-semibold">
                          ${item.symbol} · ${item.positionUsd.toFixed(2)}
                        </span>
                        <span
                          className={
                            item.status === 'EXECUTED' || item.status === 'SIMULATED'
                              ? 'text-emerald-400 inline-flex items-center gap-1'
                              : item.status === 'PENDING'
                                ? 'text-amber-300'
                                : 'text-red-400'
                          }
                        >
                          {(item.status === 'EXECUTED' || item.status === 'SIMULATED') && (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {item.status}
                        </span>
                      </div>
                      <div className="text-slate-400 truncate">{item.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
