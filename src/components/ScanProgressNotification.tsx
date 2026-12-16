import React, { useEffect, useState } from 'react';
import { 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink, 
  X, 
  Activity, 
  ShieldCheck, 
  Terminal, 
  Zap, 
  Flame, 
  Clock, 
  Layers, 
  Check
} from 'lucide-react';
import { GasFeeTooltip } from './GasFeeTooltip';

export type ScanStageId = 
  | 'IDLE'
  | 'RPC_HANDSHAKE'
  | 'DEX_SCAN'
  | 'AI_GROUNDING'
  | 'BYTECODE_AUDIT'
  | 'TVL_CROSSCHECK'
  | 'SYNTHESIZING'
  | 'COMPLETE'
  | 'REJECTED'
  | 'ERROR';

export interface ScanStageInfo {
  id: ScanStageId;
  label: string;
  shortLabel: string;
  detail: string;
  targetProgress: number;
}

export const SCAN_STAGES: ScanStageInfo[] = [
  {
    id: 'RPC_HANDSHAKE',
    label: 'Stage 1/5: On-Chain RPC & Node Verification',
    shortLabel: 'RPC Check',
    detail: 'Pinging Ethereum, Base, and Solana archive nodes to ensure RPC block heights and state readiness.',
    targetProgress: 18
  },
  {
    id: 'DEX_SCAN',
    label: 'Stage 2/5: Cross-DEX Pool & Orderbook Scrape',
    shortLabel: 'DEX Scan',
    detail: 'Querying Uniswap v3, Raydium, Aerodrome, and DeDust liquidity pools with $500K+ floor.',
    targetProgress: 42
  },
  {
    id: 'AI_GROUNDING',
    label: 'Stage 3/5: Gemini 3.8 Flash & Telegram Alpha Grounding',
    shortLabel: 'AI Grounding',
    detail: 'Synthesizing a grounded narrative from verified snapshot data. Telegram channel ingestion is not connected.',
    targetProgress: 68
  },
  {
    id: 'BYTECODE_AUDIT',
    label: 'Stage 4/5: Bytecode Static Audit & Honeypot Analysis',
    shortLabel: 'Bytecode Audit',
    detail: 'Verifying on-chain bytecode length, non-zero code deployment, and honeypot proxy traps.',
    targetProgress: 82
  },
  {
    id: 'TVL_CROSSCHECK',
    label: 'Stage 5/5: DefiLlama TVL & Liquidity Cross-Check',
    shortLabel: 'TVL Cross-Check',
    detail: 'Comparing DexScreener LP depth against DefiLlama protocol TVL & CoinGecko (≤20% divergence threshold).',
    targetProgress: 94
  }
];

interface ScanProgressNotificationProps {
  isScanning: boolean;
  progress: number;
  stage: ScanStageId;
  statusMessage: string | null;
  discoveredToken?: {
    ticker: string;
    name?: string;
    chain: string;
    contractAddress: string;
    uniswapUrl?: string;
  } | null;
  onDismiss: () => void;
}

export const ScanProgressNotification: React.FC<ScanProgressNotificationProps> = ({
  isScanning,
  progress,
  stage,
  statusMessage,
  discoveredToken,
  onDismiss
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Timer counter during scanning
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isScanning) {
      setElapsedSeconds(0);
      interval = setInterval(() => {
        setElapsedSeconds((prev) => +(prev + 0.1).toFixed(1));
      }, 100);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isScanning]);

  if (!isScanning && !statusMessage && !discoveredToken) {
    return null;
  }

  const isComplete = stage === 'COMPLETE';
  const isRejected = stage === 'REJECTED';
  const isError = stage === 'ERROR';

  const clampedProgress = Math.min(Math.max(progress, 0), 100);

  // Get active stage index
  const getCurrentStageIndex = () => {
    switch (stage) {
      case 'RPC_HANDSHAKE': return 0;
      case 'DEX_SCAN': return 1;
      case 'AI_GROUNDING': return 2;
      case 'BYTECODE_AUDIT': return 3;
      case 'TVL_CROSSCHECK': return 4;
      case 'SYNTHESIZING': return 4;
      case 'COMPLETE': return 5;
      default: return 0;
    }
  };

  const currentStageIndex = getCurrentStageIndex();

  return (
    <div 
      id="scan-progress-notification-banner"
      className="w-full bg-[#101010] border border-[#2D2D2D] rounded-none shadow-2xl overflow-hidden font-mono text-xs transition-all duration-300 relative"
      style={{
        borderColor: isComplete ? '#00FF41' : isRejected ? '#EF4444' : isError ? '#EAB308' : '#D4AF37'
      }}
    >
      {/* Top Header Row */}
      <div className="p-3 sm:p-4 bg-gradient-to-r from-[#141414] via-[#111111] to-[#141414] border-b border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        
        {/* Left: Indicator & Status Title */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className={`p-1.5 shrink-0 ${
            isComplete 
              ? 'bg-[#00FF41]/15 text-[#00FF41] border border-[#00FF41]/40' 
              : isRejected 
              ? 'bg-red-500/15 text-red-400 border border-red-500/40' 
              : isError
              ? 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/40'
              : 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/40'
          }`}>
            {isScanning ? (
              <Activity className="w-4 h-4 animate-spin text-[#D4AF37]" />
            ) : isComplete ? (
              <CheckCircle2 className="w-4 h-4 text-[#00FF41]" />
            ) : isRejected ? (
              <AlertCircle className="w-4 h-4 text-red-400" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
              <span className="font-bold text-white uppercase tracking-tight text-xs">
                {isScanning ? 'Multi-Stage Deep On-Chain Scan' : isComplete ? 'Scan Discovery Verified' : 'Scan Audit Report'}
              </span>
              
              <span className={`text-[10px] px-2 py-0.2 border font-bold ${
                isComplete 
                  ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/50' 
                  : isRejected 
                  ? 'bg-red-950/60 text-red-400 border-red-500/50' 
                  : 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50'
              }`}>
                {clampedProgress}% COMPLETE
              </span>

              {isScanning && (
                <span className="text-[10px] text-gray-400 flex items-center gap-1 font-sans">
                  <Clock className="w-2.5 h-2.5 text-gray-500" />
                  <span>{elapsedSeconds.toFixed(1)}s elapsed</span>
                </span>
              )}
            </div>

            <p className="text-[11px] text-gray-300 font-sans mt-0.5 line-clamp-2 leading-relaxed">
              {statusMessage || 'Initializing Gemini 3.8 Flash on-chain scanning daemon...'}
            </p>
          </div>
        </div>

        {/* Right: Quick Actions & Dismiss Button */}
        <div className="flex items-center space-x-2 self-end sm:self-auto shrink-0">
          {discoveredToken?.uniswapUrl && (
            <div className="flex items-center space-x-1.5">
              <a
                href={discoveredToken.uniswapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold uppercase text-[11px] flex items-center space-x-1 transition-all shadow-[0_0_12px_rgba(0,255,65,0.3)] cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 fill-black" />
                <span>TRADE ${discoveredToken.ticker}</span>
                <ExternalLink className="w-3 h-3 ml-0.5" />
              </a>
              <GasFeeTooltip chain={discoveredToken.chain} size="sm" />
            </div>
          )}

          <button 
            type="button"
            onClick={onDismiss}
            className="p-1.5 bg-[#1C1C1C] hover:bg-[#282828] text-gray-400 hover:text-white border border-[#333] transition-colors cursor-pointer"
            title="Dismiss Notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

      {/* CSS Multi-Stage Progress Bar Component */}
      <div className="p-3 sm:px-4 sm:py-3 bg-[#0A0A0A] space-y-2.5">
        
        {/* Progress Bar Track */}
        <div className="w-full bg-[#1A1A1A] h-2.5 border border-[#333] p-0.5 relative overflow-hidden flex items-center">
          <div 
            className={`h-full transition-all duration-300 ease-out relative ${
              isComplete
                ? 'bg-[#00FF41] shadow-[0_0_10px_rgba(0,255,65,0.8)]'
                : isRejected
                ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]'
                : 'bg-gradient-to-r from-[#D4AF37] via-[#00FF41] to-[#00FF41] scan-progress-striped scan-laser-glow'
            }`}
            style={{ width: `${clampedProgress}%` }}
          >
            {/* Laser Head Lead */}
            {isScanning && (
              <span className="absolute right-0 top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#FFF] animate-pulse" />
            )}
          </div>
        </div>

        {/* Multi-Stage Step Trackers (Responsive Grid) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 text-[10px]">
          {SCAN_STAGES.map((st, idx) => {
            const isStagePassed = clampedProgress >= st.targetProgress || isComplete;
            const isStageActive = isScanning && currentStageIndex === idx;
            const isStagePending = clampedProgress < st.targetProgress && !isComplete && !isStageActive;

            return (
              <div
                key={st.id}
                className={`p-1.5 border transition-all flex items-center justify-between gap-1.5 ${
                  isStageActive
                    ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-white shadow-[0_0_8px_rgba(212,175,55,0.2)]'
                    : isStagePassed
                    ? 'bg-[#00FF41]/10 border-[#00FF41]/40 text-gray-200'
                    : 'bg-[#121212] border-[#222] text-gray-500'
                }`}
              >
                <div className="flex items-center space-x-1.5 min-w-0">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isStageActive
                      ? 'bg-[#D4AF37] animate-ping'
                      : isStagePassed
                      ? 'bg-[#00FF41]'
                      : 'bg-gray-700'
                  }`} />
                  <span className={`truncate font-bold ${isStageActive ? 'text-[#D4AF37]' : isStagePassed ? 'text-[#00FF41]' : 'text-gray-400'}`}>
                    {st.shortLabel}
                  </span>
                </div>

                <div className="shrink-0 text-[9px] font-mono font-bold">
                  {isStageActive ? (
                    <span className="text-[#D4AF37] animate-pulse">RUNNING...</span>
                  ) : isStagePassed ? (
                    <span className="text-[#00FF41] flex items-center">✓</span>
                  ) : (
                    <span className="text-gray-600">WAITING</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </div>

      {/* Discovered Candidate Token Details Strip (If present) */}
      {discoveredToken && (
        <div className="px-3 sm:px-4 py-2 bg-[#0E150F] border-t border-[#00FF41]/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center space-x-2">
            <span className="text-gray-400">Verified Target:</span>
            <strong className="text-white font-bold">${discoveredToken.ticker}</strong>
            <span className="text-[10px] px-1.5 py-0.2 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 uppercase font-bold">
              {discoveredToken.chain}
            </span>
            <code className="text-gray-400 text-[10px] font-mono hidden md:inline">
              {discoveredToken.contractAddress}
            </code>
          </div>

          <div className="flex items-center space-x-2 text-[10px]">
            <span className="text-[#00FF41] flex items-center gap-1 font-bold">
              <ShieldCheck className="w-3 h-3" />
              <span>Bytecode Verified Non-Zero</span>
            </span>
          </div>
        </div>
      )}

    </div>
  );
};
