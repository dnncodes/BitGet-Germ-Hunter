import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { GoldenGermCard } from './components/GoldenGermCard';
import { TelegramAlphaRadar } from './components/TelegramAlphaRadar';
import { CustomTokenSleuth } from './components/CustomTokenSleuth';
import { EliminationLog } from './components/EliminationLog';
import { PortfolioCalculator } from './components/PortfolioCalculator';
import { TLDRBroadcast } from './components/TLDRBroadcast';
import { ArchitectureBlueprint } from './components/ArchitectureBlueprint';
import { GoldenGermAuditor } from './components/GoldenGermAuditor';
import { OutcomeHistoryTracker } from './components/OutcomeHistoryTracker';
import { WhaleWatchingService } from './components/WhaleWatchingService';
import { BitgetAutomationTerminal } from './components/BitgetAutomationTerminal';
import { BitgetDeepLinkTarget } from './components/BitgetQuantSniperConsole';
import { GoldenAssetsRadar } from './components/GoldenAssetsRadar';
import { WhaleWatchHub } from './components/WhaleWatchHub';
import { SecurityTab } from './components/SecurityTab';
import { OnboardingWizardModal } from './components/OnboardingWizardModal';
import { MonetizationModal } from './components/MonetizationModal';
import { BitgetApiKeyModal } from './components/BitgetApiKeyModal';
import { CachedDataSyncModal } from './components/CachedDataSyncModal';
import { ManualReviewQueueModal } from './components/ManualReviewQueueModal';
import { DataDiscrepancyDashboardModal } from './components/DataDiscrepancyDashboardModal';
import { PriceAlertBanner } from './components/PriceAlertBanner';
import {
  GateConfigPanel,
  LiveRunTelemetryPanel,
  SnapshotProvenanceBanner,
} from './components/LiveSnapshotStrip';
import { useFirebase } from './contexts/FirebaseContext';
import {
  fetchLatestScanRunFromFirestore,
  getFirebaseIdToken,
  persistAlertDeliveryToFirestore,
  persistScanRunAndSnapshotsToFirestore,
} from './firebase';
import { killSwitch } from './utils/killSwitch';
import {
  AlertDelivery,
  DEFAULT_SCAN_CONFIG,
  GermSnapshot,
  ScanConfig,
  ScanRun,
  SnapshotStatus,
} from './engine/scanTypes';
import { isRunStale } from './engine/quantEngine';
import { snapshotToGoldenGerm } from './engine/snapshotAdapter';
import { priceAlertService } from './utils/priceAlertService';
import { monetizationService } from './utils/monetizationConfig';
import { haptic } from './utils/hapticFeedback';
import { copyToClipboardSafe } from './utils/clipboard';
import { get_uniswap_swap_url } from './utils/blockchain';
import { ScanProgressNotification, ScanStageId } from './components/ScanProgressNotification';
import { PriceFilterPanel } from './components/PriceFilterPanel';
import { TwoFactorPanel } from './components/TwoFactorPanel';
import { SignalHistoryPanel } from './components/SignalHistoryPanel';
import type { SignalRecord, Candle } from './audit/signalLedger';
import { recordSnapshots, loadSignals } from './audit/signalRecorder';
import { browserKeyValueStore as signalStore } from './audit/browserStore';
import { loadCandlesForSignals } from './audit/candleClient';
import { loadPriceFilter, applyPriceFilter } from './engine/priceFilter';
import { GoldenGerm, ScanFilter } from './types';

import { 
  ShieldCheck, 
  Search, 
  RefreshCw, 
  Send, 
  Layers, 
  AlertTriangle, 
  SlidersHorizontal, 
  FileCode2, 
  Copy, 
  Check, 
  Terminal, 
  ArrowUpDown,
} from 'lucide-react';

export type QuickSortOption = 
  | 'score_desc'
  | 'liquidity_desc'
  | 'liquidity_asc'
  | 'market_cap_desc'
  | 'market_cap_asc'
  | 'entry_date_desc'
  | 'entry_date_asc';

export default function App() {
  const { user, isAdmin, watchlist } = useFirebase();
  const [scanRun, setScanRun] = useState<ScanRun | null>(null);
  const [signalRecords, setSignalRecords] = useState<SignalRecord[]>(() => loadSignals(signalStore));
  const [candlesById, setCandlesById] = useState<Record<string, Candle[]>>({});

  // Fetch candles only for signals not yet loaded. Failed lookups stay absent and report NO DATA.
  useEffect(() => {
    let cancelled = false;
    const pending = signalRecords.filter((s) => s.candleRefs && !candlesById[s.id]);
    if (pending.length === 0) return;
    loadCandlesForSignals(pending, (url) => fetch(url)).then((found) => {
      if (!cancelled && Object.keys(found).length > 0) {
        setCandlesById((prev) => ({ ...prev, ...found }));
      }
    });
    return () => {
      cancelled = true;
    };
    // candlesById is intentionally read but not a dependency: adding it would refetch on every load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalRecords]);
  const [snapshots, setSnapshots] = useState<GermSnapshot[]>([]);
  const [scanConfig, setScanConfig] = useState<ScanConfig>(DEFAULT_SCAN_CONFIG);
  const [alertDeliveries, setAlertDeliveries] = useState<AlertDelivery[]>([]);
  const [statusFilter, setStatusFilter] = useState<SnapshotStatus | 'ALL'>('QUALIFIED');
  const [showGateConfig, setShowGateConfig] = useState<boolean>(false);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [firestoreSyncedRunId, setFirestoreSyncedRunId] = useState<string | null>(null);
  const lastSyncedRunIdRef = React.useRef<string | null>(null);

  const [quickSort, setQuickSort] = useState<QuickSortOption>('score_desc');
  const [activeTab, setActiveTab] = useState<'radar' | 'assets' | 'whale_watch' | 'telegram' | 'sleuth' | 'bitget' | 'security' | 'eliminations' | 'portfolio' | 'architecture' | 'auditor' | 'history'>('radar');
  const [showBitgetModal, setShowBitgetModal] = useState(false);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [showMonetizationModal, setShowMonetizationModal] = useState(false);
  const [showReviewQueueModal, setShowReviewQueueModal] = useState(false);
  const [showDiscrepancyDashboardModal, setShowDiscrepancyDashboardModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanStage, setScanStage] = useState<ScanStageId>('IDLE');
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [discoveredToken, setDiscoveredToken] = useState<{
    ticker: string;
    name?: string;
    chain: string;
    contractAddress: string;
    uniswapUrl?: string;
  } | null>(null);
  const [selectedSnapshotForTelegram, setSelectedSnapshotForTelegram] = useState<GermSnapshot | null>(null);
  const [deepLinkTarget, setDeepLinkTarget] = useState<BitgetDeepLinkTarget | null>(null);
  const [showAllJsonModal, setShowAllJsonModal] = useState(false);
  const [copiedAllJson, setCopiedAllJson] = useState(false);

  // Hydrate direct Telegram execution deep-links (?tab=bitget&snipeRunId=...&tokenId=...&clientOid=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const snipeRunId = params.get('snipeRunId') || undefined;
    const tokenId = params.get('tokenId') || undefined;
    const clientOid = params.get('clientOid') || undefined;

    if (tabParam === 'bitget' || snipeRunId || tokenId || clientOid) {
      setActiveTab('bitget');
      if (snipeRunId || tokenId || clientOid) {
        setDeepLinkTarget({ runId: snipeRunId, tokenId, clientOid });
      }
    }
  }, []);

  const isRunExpired = React.useMemo(() => isRunStale(scanRun, nowTickMs), [scanRun, nowTickMs]);
  const remainingSeconds = React.useMemo(() => {
    if (!scanRun) return 0;
    const exp = Date.parse(scanRun.expiresAt);
    if (!Number.isFinite(exp)) return 0;
    return Math.max(0, Math.floor((exp - nowTickMs) / 1000));
  }, [scanRun, nowTickMs]);

  const gems = React.useMemo(() => snapshots.map(snapshotToGoldenGerm), [snapshots]);

  // 1-second TTL countdown tick
  useEffect(() => {
    const timer = setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Purge legacy un-expiring cached_golden_germs on startup so stale seed data never loads
  useEffect(() => {
    try {
      localStorage.removeItem('cached_golden_germs');
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const applyLiveScanPayload = React.useCallback(
    (payload: {
      run?: ScanRun | null;
      snapshots?: GermSnapshot[];
      config?: ScanConfig;
      deliveries?: AlertDelivery[];
    }) => {
      if (payload.config) setScanConfig(payload.config);
      if (Array.isArray(payload.deliveries)) setAlertDeliveries(payload.deliveries);
      if (payload.run) setScanRun(payload.run);
      if (Array.isArray(payload.snapshots)) {
        setSnapshots(payload.snapshots);
        // The user's price filter decides which snapshots are recorded as signals. It is applied
        // here, on the client, to newly recorded signals only.
        const priceFilter = loadPriceFilter(signalStore);
        setSignalRecords(
          recordSnapshots(signalStore, payload.snapshots, (s) => applyPriceFilter(s.priceUsd, priceFilter).pass),
        );
        payload.snapshots.forEach((s) => {
          priceAlertService.evaluatePrice(s.symbol, s.priceUsd);
        });
        const topQ = payload.snapshots.find((s) => s.status === 'QUALIFIED') || payload.snapshots[0] || null;
        setSelectedSnapshotForTelegram((prev) => {
          if (!prev) return topQ;
          const match = payload.snapshots!.find((s) => s.tokenId === prev.tokenId);
          return match || topQ;
        });
      }
    },
    []
  );

  // Hydrate latest live scan from Express backend (and Firestore fallback for signed-in users), never static seeds
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const res = await fetch('/api/scans/latest');
        if (res.ok) {
          const data = await res.json();
          if (active && data.run && Array.isArray(data.snapshots) && data.snapshots.length > 0) {
            applyLiveScanPayload(data);
            setIsInitialLoading(false);
            return;
          }
        }

        // If backend warm scan hasn't finished yet, try latest non-expired Firestore snapshot for signed-in users
        if (user) {
          const fsLatest = await fetchLatestScanRunFromFirestore();
          if (active && fsLatest.run && fsLatest.snapshots.length > 0 && !isRunStale(fsLatest.run)) {
            applyLiveScanPayload({ run: fsLatest.run, snapshots: fsLatest.snapshots });
            setIsInitialLoading(false);
          }
        }

        // Trigger a live scan immediately so first-time visitors see verified real-time market snapshots
        const runRes = await fetch('/api/scans/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (runRes.ok && active) {
          const runData = await runRes.json();
          applyLiveScanPayload(runData);
        }
      } catch (err) {
        console.warn('[LiveScan] Initial hydration failed:', err);
      } finally {
        if (active) setIsInitialLoading(false);
      }
    };

    hydrate();
    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch('/api/scans/latest');
        if (res.ok && active) {
          const data = await res.json();
          if (data.run && data.snapshots?.length > 0) {
            applyLiveScanPayload(data);
          }
        }
      } catch {
        // Keep current state until next poll
      }
    }, 60_000);

    return () => {
      active = false;
      clearInterval(pollInterval);
    };
  }, [applyLiveScanPayload, user]);

  // Sync per-user server Kill Switch & drawdown state on auth change
  useEffect(() => {
    killSwitch.syncFromServer().catch(() => {});
  }, [user]);

  // Sync canonical live runs and snapshots to Firestore when signed in as verified admin
  useEffect(() => {
    if (!isAdmin || !scanRun || scanRun.status === 'FAILED' || snapshots.length === 0) return;
    if (lastSyncedRunIdRef.current === scanRun.runId) return;
    lastSyncedRunIdRef.current = scanRun.runId;
    persistScanRunAndSnapshotsToFirestore(scanRun, snapshots).then((ok) => {
      if (ok) {
        setFirestoreSyncedRunId(scanRun.runId);
      }
    });
  }, [isAdmin, scanRun, snapshots]);

  // Filters
  const [filters, setFilters] = useState<ScanFilter>({
    chain: 'all',
    narrative: 'all',
    recommendation: 'all',
    minLiquidity: 0,
    maxMarketCap: 10_000_000_000,
    searchQuery: ''
  });

  const handleTriggerScan = async (overrideConfig?: ScanConfig) => {
    const allowed = monetizationService.recordScan();
    if (!allowed) {
      haptic.playTerminalBlip('fail');
      setShowMonetizationModal(true);
      return;
    }

    const effectiveConfig = overrideConfig || scanConfig;
    setIsScanning(true);
    setDiscoveredToken(null);
    haptic.triggerVisualFlash('btn-scan-deep', 'scan');

    setScanStage('DEX_SCAN');
    setScanProgress(25);
    setScanMessage('Stage 1/3: Discovering live multi-chain pairs via DexScreener + tracked watchlist...');

    try {
      const watchlistSeeds = watchlist
        .filter((w) => w.isActive && w.contractAddress && w.chain)
        .map((w) => ({ chain: w.chain, contractAddress: w.contractAddress }));

      setScanStage('AI_GROUNDING');
      setScanProgress(60);
      setScanMessage('Stage 2/3: Running deterministic hard gates, universe normalization, and grounded Gemini synthesis...');

      const res = await fetch('/api/scans/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            ttlMinutes: effectiveConfig.ttlMinutes,
            maxPriceUsd: effectiveConfig.maxPriceUsd,
            minLiquidityUsd: effectiveConfig.minLiquidityUsd,
            minMarketCapUsd: effectiveConfig.minMarketCapUsd,
            maxMarketCapUsd: effectiveConfig.maxMarketCapUsd,
            minVlvRatio: effectiveConfig.minVlvRatio,
            maxVlvBlowoffRatio: effectiveConfig.maxVlvBlowoffRatio,
            maxFdvToMcapRatio: effectiveConfig.maxFdvToMcapRatio,
            maxTaxPct: effectiveConfig.maxTaxPct,
            maxSourceDivergencePct: effectiveConfig.maxSourceDivergencePct,
            stopLossPct: effectiveConfig.stopLossPct,
            quantWeight: effectiveConfig.quantWeight,
            qualWeight: effectiveConfig.qualWeight,
          },
          watchlist: watchlistSeeds,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Live scan failed (HTTP ${res.status})`);
      }

      setScanStage('SYNTHESIZING');
      setScanProgress(92);
      applyLiveScanPayload(data);

      const topQualified: GermSnapshot | undefined = (data.snapshots || []).find(
        (s: GermSnapshot) => s.status === 'QUALIFIED'
      );

      if (topQualified) {
        setDiscoveredToken({
          ticker: topQualified.symbol,
          name: topQualified.name,
          chain: topQualified.chain,
          contractAddress: topQualified.contractAddress,
          uniswapUrl: get_uniswap_swap_url(topQualified.contractAddress, topQualified.chain, topQualified.symbol),
        });
      }

      haptic.triggerVisualFlash('btn-scan-deep', 'success');
      haptic.playTerminalBlip('success');
      setScanStage('COMPLETE');
      setScanProgress(100);
      setScanMessage(
        `Live scan ${data.run?.runId || ''} complete: ${data.run?.qualifiedCount ?? 0} qualified, ${data.run?.watchCount ?? 0} watch, ${(data.run?.conflictedCount ?? 0) + (data.run?.disqualifiedCount ?? 0)} blocked from ${data.run?.universeCount ?? 0} discovered tokens.`
      );
      setTimeout(() => {
        setScanMessage(null);
        setScanStage('IDLE');
      }, 7000);
    } catch (e: any) {
      haptic.triggerVisualFlash('btn-scan-deep', 'fail');
      haptic.playTerminalBlip('fail');
      setScanStage('ERROR');
      setScanProgress(100);
      setScanMessage(e?.message || 'Live scan failed. Please retry.');
      setTimeout(() => {
        setScanMessage(null);
        setScanStage('IDLE');
      }, 6000);
    } finally {
      setIsScanning(false);
    }
  };

  const handleDispatchTelegram = async (snapshot: GermSnapshot): Promise<AlertDelivery | null> => {
    const idToken = await getFirebaseIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const res = await fetch('/api/alerts/telegram/dispatch', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        snapshotId: snapshot.id,
        tier: snapshot.rank === 1 ? 'RANK_1' : 'TOP_3',
        channel: 'TELEGRAM',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Telegram alert dispatch failed (HTTP ${res.status})`);
    }
    if (Array.isArray(data.deliveries)) {
      setAlertDeliveries(data.deliveries);
    }
    if (data.delivery && isAdmin) {
      persistAlertDeliveryToFirestore(data.delivery).catch(() => {});
    }
    return data.delivery || null;
  };

  const statusCounts = React.useMemo(() => {
    return {
      QUALIFIED: snapshots.filter((s) => s.status === 'QUALIFIED').length,
      WATCH: snapshots.filter((s) => s.status === 'WATCH').length,
      CONFLICTED: snapshots.filter((s) => s.status === 'CONFLICTED').length,
      DISQUALIFIED: snapshots.filter((s) => s.status === 'DISQUALIFIED').length,
      ALL: snapshots.length,
    };
  }, [snapshots]);

  const filteredGems = gems.filter((gem) => {
    const snap = gem.live_snapshot;
    if (snap && statusFilter !== 'ALL' && snap.status !== statusFilter) {
      return false;
    }
    // Enforce strict TTL exclusion from active QUALIFIED rankings when run is stale
    if (isRunExpired && statusFilter === 'QUALIFIED') {
      return false;
    }
    const matchesChain = filters.chain === 'all' || gem.chain.toLowerCase() === filters.chain.toLowerCase();
    const matchesSearch =
      filters.searchQuery === '' ||
      gem.token_name.toLowerCase().includes(filters.searchQuery.toLowerCase()) ||
      gem.ticker.toLowerCase().includes(filters.searchQuery.toLowerCase()) ||
      gem.contract_address.toLowerCase().includes(filters.searchQuery.toLowerCase());

    return matchesChain && matchesSearch;
  });

  const sortedGems = React.useMemo(() => {
    const list = [...filteredGems];
    switch (quickSort) {
      case 'liquidity_desc':
        return list.sort((a, b) => (b.liquidity || 0) - (a.liquidity || 0));
      case 'liquidity_asc':
        return list.sort((a, b) => (a.liquidity || 0) - (b.liquidity || 0));
      case 'market_cap_desc':
        return list.sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
      case 'market_cap_asc':
        return list.sort((a, b) => (a.market_cap || 0) - (b.market_cap || 0));
      case 'entry_date_desc':
        return list.sort((a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0));
      case 'entry_date_asc':
        return list.sort((a, b) => (a.lastUpdated || 0) - (b.lastUpdated || 0));
      case 'score_desc':
      default:
        return list.sort((a, b) => {
          const scoreDiff = (b.live_snapshot?.compositeScore ?? 0) - (a.live_snapshot?.compositeScore ?? 0);
          if (scoreDiff !== 0) return scoreDiff;
          return (b.liquidity || 0) - (a.liquidity || 0);
        });
    }
  }, [filteredGems, quickSort]);

  const getAllGemsCleanJSON = () => {
    const clean = gems.map(({ audit, id, ...rest }: any) => rest);
    return JSON.stringify(clean, null, 2);
  };

  const copyAllJSON = async () => {
    await copyToClipboardSafe(getAllGemsCleanJSON());
    setCopiedAllJson(true);
    setTimeout(() => setCopiedAllJson(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#E0E0E0] selection:bg-[#D4AF37] selection:text-black flex flex-col font-sans">
      
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onTriggerScan={() => handleTriggerScan()}
        isScanning={isScanning}
        totalGems={statusCounts.QUALIFIED}
        scanConfig={scanConfig}
        snapshots={snapshots}
        scanRun={scanRun}
        onOpenOnboarding={() => setShowOnboardingWizard(true)}
        onOpenMonetization={() => setShowMonetizationModal(true)}
        onOpenReviewQueue={() => setShowReviewQueueModal(true)}
        onOpenDiscrepancyDashboard={() => setShowDiscrepancyDashboardModal(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4">

        {/* Stale Snapshot TTL Guard Banner */}
        {scanRun && isRunExpired && (
          <div className="bg-[#13171D] border border-amber-500/60 p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  STALE SNAPSHOT GUARD — Active Rankings Paused
                </div>
                <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                  Run {scanRun.runId} expired at {scanRun.expiresAt}. Expired records are excluded from active Rank #1–#N slots until a fresh scan completes.
                </p>
              </div>
            </div>
            <button
              onClick={() => handleTriggerScan()}
              disabled={isScanning}
              className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c5a02f] disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>Run Fresh Live Scan</span>
            </button>
          </div>
        )}

        <TwoFactorPanel />
        <PriceFilterPanel />
        <SignalHistoryPanel signals={signalRecords} candlesBySignalId={candlesById} />

        {/* Multi-Stage Scan Progress Bar Notification Component */}
        <ScanProgressNotification 
          isScanning={isScanning}
          progress={scanProgress}
          stage={scanStage}
          statusMessage={scanMessage}
          discoveredToken={discoveredToken}
          onDismiss={() => {
            setScanMessage(null);
            setDiscoveredToken(null);
            setScanStage('IDLE');
          }}
        />

        {/* Tab 1: Primary Radar View */}
        {activeTab === 'radar' && (
          <div className="space-y-4">
            
            {/* Top Quantitative Mission & Real-Time Run Telemetry Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              
              {/* Mission Banner */}
              <div className="lg:col-span-7 bg-[#13171D] border border-[#232A35] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums mb-2">
                    <span className="text-[#D4AF37] font-semibold">Sub-${scanConfig.maxPriceUsd.toFixed(2)} Asymmetric Sniper</span>
                    <span aria-hidden="true">·</span>
                    <span>{scanConfig.ttlMinutes}m TTL</span>
                    <span aria-hidden="true">·</span>
                    <span>Log-Return σ + OLS Regression</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance">
                    Sub-$1.00 Asymmetric Altcoin Scanner & Fail-Closed Quant Matrix
                  </h1>
                  <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                    Ingests live DexScreener discovery, Finnhub macro & candle feeds, Bitget Spot V2 orderbooks, and GoPlus contract telemetry. Enforces strict price ceiling, liquidity, tax, divergence, and anti-blowoff gates with deterministic Kelly & drawdown sizing.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#232A35] flex flex-wrap items-center gap-2">
                  <button
                    id="btn-configure-gates"
                    onClick={() => setShowGateConfig((v) => !v)}
                    className="px-3.5 py-2 bg-[#1A2029] hover:bg-[#232A35] text-white text-xs font-medium inline-flex items-center gap-1.5 border border-[#2E3746] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{showGateConfig ? 'Hide Gate Settings' : 'Configure Gates & TTL'}</span>
                  </button>

                  <button
                    id="btn-view-all-json"
                    onClick={() => setShowAllJsonModal(true)}
                    className="px-3.5 py-2 bg-[#1A2029] hover:bg-[#232A35] text-white text-xs font-medium inline-flex items-center gap-1.5 border border-[#2E3746] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Inspect Snapshot JSON</span>
                  </button>

                  <button
                    id="btn-open-onboarding-wizard"
                    onClick={() => setShowOnboardingWizard(true)}
                    className="px-3.5 py-2 bg-[#1A2029] hover:bg-[#232A35] text-emerald-400 text-xs font-medium inline-flex items-center gap-1.5 border border-[#2E3746] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>3-Step Onboarding Setup</span>
                  </button>

                  <button
                    id="btn-view-tldr-top"
                    onClick={() => {
                      const top = snapshots.find((s) => s.status === 'QUALIFIED') || snapshots[0] || null;
                      setSelectedSnapshotForTelegram(top);
                    }}
                    disabled={snapshots.length === 0}
                    className="px-3.5 py-2 bg-[#1A2029] hover:bg-[#232A35] disabled:opacity-45 text-sky-400 text-xs font-medium inline-flex items-center gap-1.5 border border-[#2E3746] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Grounded Telegram TLDR</span>
                  </button>
                </div>
              </div>

              {/* Real-Time Scan Run & Source Health Telemetry Panel */}
              <div className="lg:col-span-5 flex flex-col">
                <LiveRunTelemetryPanel
                  run={scanRun}
                  isStale={isRunExpired}
                  remainingSeconds={remainingSeconds}
                  isScanning={isScanning}
                  firestoreSyncedRunId={firestoreSyncedRunId}
                  onTriggerLiveScan={() => handleTriggerScan()}
                />
              </div>

            </div>

            {/* Configurable Hard Gates & TTL Drawer */}
            {showGateConfig && (
              <GateConfigPanel
                config={scanConfig}
                isScanning={isScanning}
                onApplyAndScan={(nextCfg) => {
                  setScanConfig(nextCfg);
                  setShowGateConfig(false);
                  handleTriggerScan(nextCfg);
                }}
              />
            )}

            {/* Grounded TLDR for Telegram Broadcast */}
            {selectedSnapshotForTelegram && (
              <TLDRBroadcast
                snapshot={selectedSnapshotForTelegram}
                scanConfig={scanConfig}
                recentDeliveries={alertDeliveries}
                onDispatchTelegram={handleDispatchTelegram}
                onExecuteOnBitget={(snap, clientOid) => {
                  setDeepLinkTarget({ runId: snap.runId, tokenId: snap.tokenId, clientOid });
                  setActiveTab('bitget');
                }}
                onClose={() => setSelectedSnapshotForTelegram(null)}
              />
            )}

            {/* Filter & Status Segmented Toolbar */}
            <div className="bg-[#13171D] border border-[#232A35] p-3 flex flex-col gap-3">
              {/* Segmented Status Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232A35] pb-2.5">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
                  {(
                    [
                      { key: 'QUALIFIED', label: 'Qualified', count: statusCounts.QUALIFIED },
                      { key: 'WATCH', label: 'Watch', count: statusCounts.WATCH },
                      { key: 'CONFLICTED', label: 'Conflicted', count: statusCounts.CONFLICTED },
                      { key: 'DISQUALIFIED', label: 'Disqualified', count: statusCounts.DISQUALIFIED },
                      { key: 'ALL', label: 'All Universe', count: statusCounts.ALL },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-3 py-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        statusFilter === tab.key
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                          : 'bg-[#0B0D10] text-slate-300 border-[#232A35] hover:text-white'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>

                <div className="text-[11px] font-mono tabular-nums text-slate-400">
                  Bounds: Price ≤ ${scanConfig.maxPriceUsd.toFixed(2)} · Liq ≥ ${(scanConfig.minLiquidityUsd / 1000).toFixed(0)}K · MCap ${(scanConfig.minMarketCapUsd / 1e6).toFixed(0)}M–${(scanConfig.maxMarketCapUsd / 1e6).toFixed(0)}M · Tax ≤ {scanConfig.maxTaxPct}% · Div ≤ {scanConfig.maxSourceDivergencePct}%
                </div>
              </div>

              {/* Search, Chain & Sort Row */}
              <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filters.searchQuery}
                    onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
                    placeholder="Filter live snapshots by token name, ticker, or contract address..."
                    className="w-full pl-9 pr-3 py-1.5 bg-[#0B0D10] border border-[#232A35] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto text-xs font-mono">
                    <span className="text-slate-500 inline-flex items-center gap-1 text-[11px]">
                      <Layers className="w-3 h-3" /> Chain:
                    </span>
                    {['all', 'Base', 'Solana', 'Arbitrum', 'Ethereum'].map((chain) => (
                      <button
                        key={chain}
                        onClick={() => setFilters((prev) => ({ ...prev, chain }))}
                        className={`px-2.5 py-1 border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          filters.chain === chain
                            ? 'bg-[#1A2029] text-[#D4AF37] border-[#D4AF37] font-semibold'
                            : 'bg-[#0B0D10] text-slate-400 border-[#232A35] hover:text-white'
                        }`}
                      >
                        {chain === 'all' ? 'All' : chain}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 bg-[#0B0D10] border border-[#232A35] px-2.5 py-1 text-xs font-mono">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <select
                      id="radar-quick-sort-select"
                      value={quickSort}
                      onChange={(e) => {
                        haptic.playTerminalBlip('click');
                        setQuickSort(e.target.value as QuickSortOption);
                      }}
                      className="bg-transparent text-[#D4AF37] font-semibold text-xs font-mono focus:outline-none cursor-pointer pr-1 py-0.5"
                      title="Sort live snapshots"
                    >
                      <option value="score_desc" className="bg-[#13171D] text-white">Composite Rank</option>
                      <option value="liquidity_desc" className="bg-[#13171D] text-white">Liquidity: High to Low</option>
                      <option value="liquidity_asc" className="bg-[#13171D] text-white">Liquidity: Low to High</option>
                      <option value="market_cap_desc" className="bg-[#13171D] text-white">Market Cap: High to Low</option>
                      <option value="market_cap_asc" className="bg-[#13171D] text-white">Market Cap: Low to High</option>
                      <option value="entry_date_desc" className="bg-[#13171D] text-white">Newest Snapshot</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Ranked Snapshots Stream */}
            <div className="space-y-4">
              {isInitialLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="bg-[#13171D] border border-[#232A35] p-5 space-y-3 animate-pulse"
                    >
                      <div className="h-4 w-1/3 bg-[#1E242E]" />
                      <div className="grid grid-cols-4 gap-3">
                        <div className="h-12 bg-[#0B0D10]" />
                        <div className="h-12 bg-[#0B0D10]" />
                        <div className="h-12 bg-[#0B0D10]" />
                        <div className="h-12 bg-[#0B0D10]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sortedGems.length === 0 ? (
                <div className="p-10 text-center bg-[#13171D] border border-[#232A35] space-y-3">
                  <p className="text-slate-300 text-sm font-medium">
                    {isRunExpired && statusFilter === 'QUALIFIED'
                      ? 'Active qualified rankings are paused because the last snapshot TTL expired.'
                      : `No tokens matched the ${statusFilter} view under current chain/search filters.`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {statusFilter === 'QUALIFIED' && statusCounts.WATCH + statusCounts.DISQUALIFIED > 0
                      ? 'You can inspect Watch / Disqualified gate verdicts or run a fresh live scan.'
                      : 'Trigger a fresh multi-chain scan or adjust your hard-gate bounds.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      onClick={() => handleTriggerScan()}
                      disabled={isScanning}
                      className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c5a02f] text-black font-semibold text-xs cursor-pointer"
                    >
                      Run Fresh Live Scan
                    </button>
                    {statusFilter !== 'ALL' && (
                      <button
                        onClick={() => {
                          setStatusFilter('ALL');
                          setFilters((prev) => ({ ...prev, chain: 'all', searchQuery: '' }));
                        }}
                        className="px-4 py-2 bg-[#1A2029] hover:bg-[#232A35] text-white border border-[#2E3746] text-xs cursor-pointer"
                      >
                        Inspect Full Universe ({statusCounts.ALL})
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                sortedGems.map((gem) => (
                  <div key={gem.id}>
                    {gem.live_snapshot && (
                      <SnapshotProvenanceBanner
                        snapshot={gem.live_snapshot}
                        isStale={isRunExpired}
                      />
                    )}
                    <GoldenGermCard
                      gem={gem}
                      onOpenTelegramSummary={(g) =>
                        setSelectedSnapshotForTelegram(g.live_snapshot || null)
                      }
                      onOpenBitgetTerminal={() => {
                        if (gem.live_snapshot) {
                          setDeepLinkTarget({
                            runId: gem.live_snapshot.runId,
                            tokenId: gem.live_snapshot.tokenId,
                          });
                        }
                        setActiveTab('bitget');
                      }}
                    />
                  </div>
                ))
              )}
            </div>

          </div>
        )}

        {/* Tab: Golden Assets Germs (Wall Street AI Equities) */}
        {activeTab === 'assets' && <GoldenAssetsRadar />}

        {/* Tab: Whale Watch & Smart Money Flow Hub */}
        {activeTab === 'whale_watch' && <WhaleWatchHub gems={gems} />}

        {/* Tab 2: Telegram Alpha Feeds */}
        {activeTab === 'telegram' && (
          <TelegramAlphaRadar
            alertDeliveries={alertDeliveries}
            snapshots={snapshots}
            onOpenTelegramSummary={(snap) => {
              setSelectedSnapshotForTelegram(snap);
              setActiveTab('radar');
            }}
          />
        )}

        {/* Tab 3: Custom Token Sleuth */}
        {activeTab === 'sleuth' && <CustomTokenSleuth />}

        {/* Tab: Bitget Automation Suite & Terminal */}
        {activeTab === 'bitget' && (
          <BitgetAutomationTerminal
            snapshots={snapshots}
            scanConfig={scanConfig}
            isRunExpired={isRunExpired}
            deepLinkTarget={deepLinkTarget}
            onClearDeepLink={() => setDeepLinkTarget(null)}
          />
        )}

        {/* Tab: Institutional Security Engine & WebCrypto Vault v3.1 */}
        {activeTab === 'security' && (
          <SecurityTab
            onOpenBitgetModal={() => setShowBitgetModal(true)}
            onNavigateToBitgetTerminal={() => setActiveTab('bitget')}
          />
        )}

        {/* Tab 4: Risk & Portfolio Allocation */}
        {activeTab === 'portfolio' && (
          <PortfolioCalculator snapshots={snapshots} scanConfig={scanConfig} />
        )}

        {/* Tab 5: Elimination Log */}
        {activeTab === 'eliminations' && (
          <EliminationLog snapshots={snapshots} scanConfig={scanConfig} scanRun={scanRun} />
        )}

        {/* Tab 6: Architecture Blueprint & Python Stack */}
        {activeTab === 'architecture' && <ArchitectureBlueprint />}

        {/* Tab 7: QA Auditor v1.0 Anti-Hallucination & Data Integrity Engine */}
        {activeTab === 'auditor' && (
          <GoldenGermAuditor snapshots={snapshots} scanConfig={scanConfig} />
        )}

        {/* Tab 8: Outcome & Post-Mortem History Tracker */}
        {activeTab === 'history' && (
          <OutcomeHistoryTracker snapshots={snapshots} scanRun={scanRun} />
        )}

      </main>

      {/* Real-time Whale Watching Push Notification Service Integration */}
      <WhaleWatchingService gems={gems} />

      {/* Footer & Risk Warning */}
      <footer className="mt-8 border-t border-[#333] bg-[#0A0A0A] py-3 text-[9px] font-mono text-gray-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>LIVE FEEDS: DEXSCREENER · GOPLUS SECURITY · FINNHUB · BITGET V2 · COINGECKO · DEFILLAMA · FIREBASE</div>
          <div className="text-red-400 font-semibold">NOTICE: THIS IS NOT FINANCIAL ADVICE. DYOR. HIGH RISK ASSETS.</div>
        </div>
      </footer>

      {/* Floating Price Alert Notification Banner (Background Surveillance) */}
      <PriceAlertBanner />

      {/* All JSON Output Modal */}
      {showAllJsonModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="p-3 border-b border-[#333] flex items-center justify-between bg-[#1A1A1A]">
              <div className="flex items-center space-x-2">
                <FileCode2 className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-bold text-white text-xs font-mono uppercase">
                  RAW JSON MATRIX OUTPUT ({gems.length} OPPORTUNITIES)
                </h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  id="btn-copy-all-json"
                  onClick={copyAllJSON}
                  className="px-3 py-1 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-mono font-bold text-xs flex items-center space-x-1"
                >
                  {copiedAllJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAllJson ? 'COPIED' : 'COPY RAW JSON'}</span>
                </button>
                <button
                  onClick={() => setShowAllJsonModal(false)}
                  className="p-1 text-gray-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 bg-black font-mono text-xs text-[#00FF41]">
              <pre>{getAllGemsCleanJSON()}</pre>
            </div>
          </div>
        </div>
      )}

      {/* Legacy Cache Modal Disabled — Live Runs Governed by TTL */}
      <CachedDataSyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        cachedGems={gems}
        currentGems={gems}
        onApplySync={() => {
          setShowSyncModal(false);
          handleTriggerScan();
        }}
      />

      {/* 3-Step Institutional Terminal Onboarding Wizard Modal */}
      <OnboardingWizardModal
        isOpen={showOnboardingWizard}
        onClose={() => setShowOnboardingWizard(false)}
        onComplete={() => {
          haptic.playTerminalBlip('success');
        }}
      />

      {/* Bitget API Key & WebCrypto Vault Modal */}
      <BitgetApiKeyModal
        isOpen={showBitgetModal}
        onClose={() => setShowBitgetModal(false)}
      />

      {/* Monetization & Freemium Quota Modal */}
      <MonetizationModal
        isOpen={showMonetizationModal}
        onClose={() => setShowMonetizationModal(false)}
      />

      {/* Admin Manual Review Queue & Quarantine Modal */}
      <ManualReviewQueueModal
        isOpen={showReviewQueueModal}
        onClose={() => setShowReviewQueueModal(false)}
        onSelectTokenToInspect={(ticker) => {
          setShowReviewQueueModal(false);
          setActiveTab('radar');
          setFilters((prev) => ({ ...prev, searchQuery: ticker }));
        }}
      />

      {/* Data Discrepancy & Cross-Check Telemetry Dashboard */}
      <DataDiscrepancyDashboardModal
        isOpen={showDiscrepancyDashboardModal}
        onClose={() => setShowDiscrepancyDashboardModal(false)}
        onOpenReviewQueue={() => {
          setShowDiscrepancyDashboardModal(false);
          setShowReviewQueueModal(true);
        }}
      />

    </div>
  );
}
