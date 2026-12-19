import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert,
  ShieldX,
  Lock, 
  AlertOctagon, 
  Activity, 
  TrendingDown, 
  DollarSign, 
  Cpu, 
  Sliders, 
  Key, 
  CheckCircle2, 
  Clock, 
  Scale, 
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Radio,
  RefreshCw,
  Server
} from 'lucide-react';
import { bitgetService } from '../utils/bitgetService';
import { bitgetDiagnosticService, DiagnosticDetailedState } from '../utils/bitgetDiagnosticService';
import { BitgetConnectionStatus } from '../types/bitget';
import { haptic } from '../utils/hapticFeedback';
import { deriveAuthDisplayState } from '../utils/authDisplayState';

interface BitgetSecurityBannerProps {
  onOpenApiKeyModal?: () => void;
  onRunDiagnostic?: () => void;
}

export const BitgetSecurityBanner: React.FC<BitgetSecurityBannerProps> = ({ 
  onOpenApiKeyModal,
  onRunDiagnostic 
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [status, setStatus] = useState<BitgetConnectionStatus>(bitgetService.getConnectionStatus());
  const [isRealAccount, setIsRealAccount] = useState<boolean>(bitgetService.getIsRealAccountActive());
  const [maskedKey, setMaskedKey] = useState<string>(bitgetService.getMaskedKey());
  const [botRules, setBotRules] = useState(bitgetService.getBotRules());
  const [securityAudit, setSecurityAudit] = useState(bitgetService.getSecurityAudit());
  const [diagnostic, setDiagnostic] = useState<DiagnosticDetailedState>(bitgetDiagnosticService.getLastResult());
  const [isRunningDiag, setIsRunningDiag] = useState<boolean>(false);

  useEffect(() => {
    const unsubService = bitgetService.subscribe(() => {
      setStatus(bitgetService.getConnectionStatus());
      setIsRealAccount(bitgetService.getIsRealAccountActive());
      setMaskedKey(bitgetService.getMaskedKey());
      setBotRules(bitgetService.getBotRules());
      setSecurityAudit(bitgetService.getSecurityAudit());
    });

    const unsubDiag = bitgetDiagnosticService.subscribe((state) => {
      setDiagnostic(state);
    });

    return () => {
      unsubService();
      unsubDiag();
    };
  }, []);

  const handleTriggerDiagnostic = async () => {
    setIsRunningDiag(true);
    haptic.playTerminalBlip('click');
    try {
      const res = await bitgetDiagnosticService.runTwoStageHandshake();
      setDiagnostic(res);
      if (res.status === 'Protected') {
        haptic.playTerminalBlip('success');
      } else if (res.status === 'Warning') {
        haptic.playTerminalBlip('fail');
      }
    } finally {
      setIsRunningDiag(false);
    }
  };

  const drawdownLimit = botRules.dailyLossLimitPct || 5.0;
  const maxSingleOrder = botRules.maxSingleTradeUsd || 1000;
  const slippageCap = botRules.slippageTolerancePct || 1.5;

  // Determine Dynamic Color Status System
  // Audit v3.2 P0-A: the label comes from the same derived state the terminal uses.
  const authDisplay = deriveAuthDisplayState({ isRealAccount, diagnosticStatus: diagnostic.status });
  const getBannerStatusConfig = () => {
    switch (diagnostic.status) {
      case 'Protected':
        return {
          accentBorder: 'bg-[#00FF41]',
          borderColor: 'border-[#00FF41]/40',
          badgeBg: 'bg-[#00FF41]/15 text-[#00FF41] border-[#00FF41]/40',
          icon: <ShieldCheck className="w-5 h-5 text-[#00FF41]" />,
          iconBox: 'bg-[#00FF41]/10 border-[#00FF41]/40 text-[#00FF41]',
          statusLabel: '● STATE: PROTECTED (ZERO-PERSISTENCE LIVE)',
          subtitle: 'Active Two-Stage Diagnostic Pass • Read-Only Verified • Strict Risk Ceilings Active'
        };
      case 'Warning':
        return {
          accentBorder: 'bg-amber-500',
          borderColor: 'border-amber-500/40',
          badgeBg: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
          icon: <ShieldAlert className="w-5 h-5 text-amber-400" />,
          iconBox: 'bg-amber-500/10 border-amber-500/40 text-amber-400',
          statusLabel: '▲ STATE: RISK WARNING / RESTRICTED',
          subtitle: diagnostic.userMessage || 'Clock Drift / Permission Scope / High Volatility Safeguard Triggered'
        };
      case 'Disconnected':
      default:
        return {
          accentBorder: isRealAccount ? 'bg-red-500' : 'bg-[#D4AF37]',
          borderColor: isRealAccount ? 'border-red-500/40' : 'border-[#333]',
          badgeBg: isRealAccount ? 'bg-red-500/15 text-red-400 border-red-500/40' : 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/40',
          icon: isRealAccount ? <ShieldX className="w-5 h-5 text-red-400" /> : <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />,
          iconBox: isRealAccount ? 'bg-red-500/10 border-red-500/40 text-red-400' : 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#D4AF37]',
          statusLabel: authDisplay.mode === 'DISCONNECTED' ? `✕ STATE: ${authDisplay.label.replace('STATE: ', '')}` : `● ${authDisplay.label}`,
          subtitle: diagnostic.userMessage || 'No Active Real Account Linked • Running Safe Sandboxed Calculations'
        };
    }
  };

  const statusConfig = getBannerStatusConfig();

  return (
    <div 
      id="bitget-security-architecture-banner"
      className={`border ${statusConfig.borderColor} bg-[#0E0E0E] text-white font-mono text-xs overflow-hidden shadow-2xl relative transition-colors duration-300`}
    >
      {/* Visual Color-Coded Indicator Line */}
      <div className={`h-1.5 w-full ${statusConfig.accentBorder}`} />

      {/* Main Bar */}
      <div className="p-3.5 sm:p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-gradient-to-r from-[#121212] via-[#101010] to-[#0A0A0A]">
        {/* Left: Security Status Badge & Overview */}
        <div className="flex items-start sm:items-center space-x-3">
          <div className={`p-2.5 border flex-shrink-0 ${statusConfig.iconBox}`}>
            {statusConfig.icon}
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <span className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
                <span>GATEWAY SECURITY & DYNAMIC RISK CONTROL</span>
              </span>
              <span className={`px-2 py-0.5 border text-[10px] font-bold ${statusConfig.badgeBg}`}>
                {statusConfig.statusLabel}
              </span>
              <span className="px-2 py-0.5 bg-black/60 border border-[#333] text-gray-300 text-[10px]">
                DEFENSE SCORE: <strong className="text-[#00FF41]">{securityAudit.securityScore}/100</strong>
              </span>
            </div>
            <p className="text-gray-400 text-[11px] mt-0.5">
              {statusConfig.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Key Controls, Diagnostic Trigger & Expand Toggle */}
        <div className="flex items-center space-x-2 self-end md:self-center">
          <button
            id="btn-run-security-diagnostic"
            type="button"
            onClick={handleTriggerDiagnostic}
            disabled={isRunningDiag}
            className="px-2.5 py-1.5 bg-[#141414] hover:bg-[#1F1F1F] text-gray-300 hover:text-white border border-[#333] hover:border-[#D4AF37] text-[11px] font-bold flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
            title="Execute 2-Stage Handshake (Clock drift + Read-only permission check)"
          >
            <RefreshCw className={`w-3 h-3 text-[#D4AF37] ${isRunningDiag ? 'animate-spin' : ''}`} />
            <span>{isRunningDiag ? 'TESTING...' : 'RUN DIAGNOSTIC'}</span>
          </button>

          {onOpenApiKeyModal && (
            <button
              id="btn-banner-auth-gateway"
              type="button"
              onClick={() => {
                haptic.playTerminalBlip('click');
                onOpenApiKeyModal();
              }}
              className="px-3 py-1.5 bg-[#1C1C1C] hover:bg-[#252525] text-gray-200 hover:text-white border border-[#333] hover:border-[#00FF41] text-[11px] font-bold flex items-center space-x-1.5 transition-all cursor-pointer"
            >
              <Key className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>{isRealAccount ? 'AUTH GATEWAY' : 'CONNECT KEY'}</span>
            </button>
          )}

          <button
            id="btn-toggle-security-banner-details"
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setIsExpanded(!isExpanded);
            }}
            className="px-2.5 py-1.5 bg-black/60 hover:bg-[#1A1A1A] text-gray-400 hover:text-white border border-[#333] text-[11px] flex items-center space-x-1 transition-all cursor-pointer"
          >
            <span>{isExpanded ? 'LESS' : 'DETAILS'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Dynamic Risk Limits Row (Visualizing .env & Risk Matrix Limits) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#222] bg-[#0A0A0A]/90 text-[11px]">
        {/* Drawdown Protection */}
        <div className="p-2.5 sm:p-3 border-r border-b sm:border-b-0 border-[#222] flex items-center space-x-2.5">
          <TrendingDown className="w-4 h-4 text-red-400 flex-shrink-0" />
          <div>
            <div className="text-gray-500 text-[10px] uppercase">Max Daily Drawdown (.env)</div>
            <div className="font-bold text-white flex items-center gap-1">
              <span className="text-red-400">-{drawdownLimit.toFixed(1)}%</span>
              <span className="text-[9px] text-[#00FF41] font-normal">Auto-Kill Circuit</span>
            </div>
          </div>
        </div>

        {/* Max Order Size */}
        <div className="p-2.5 sm:p-3 border-r-0 sm:border-r border-b sm:border-b-0 border-[#222] flex items-center space-x-2.5">
          <DollarSign className="w-4 h-4 text-[#D4AF37] flex-shrink-0" />
          <div>
            <div className="text-gray-500 text-[10px] uppercase">Max Single Order (.env)</div>
            <div className="font-bold text-white flex items-center gap-1">
              <span className="text-[#D4AF37]">${maxSingleOrder.toLocaleString()} USD</span>
              <span className="text-[9px] text-gray-400 font-normal">Fat-Finger Guard</span>
            </div>
          </div>
        </div>

        {/* Slippage & Deviation Guard */}
        <div className="p-2.5 sm:p-3 border-r border-[#222] flex items-center space-x-2.5">
          <Scale className="w-4 h-4 text-cyan-400 flex-shrink-0" />
          <div>
            <div className="text-gray-500 text-[10px] uppercase">Oracle Slippage Cap</div>
            <div className="font-bold text-white flex items-center gap-1">
              <span>±{slippageCap.toFixed(1)}%</span>
              <span className="text-[9px] text-gray-400 font-normal">Sandwich Block</span>
            </div>
          </div>
        </div>

        {/* Diagnostic Handshake Status */}
        <div className="p-2.5 sm:p-3 flex items-center space-x-2.5">
          <Activity className="w-4 h-4 text-[#00FF41] flex-shrink-0" />
          <div>
            <div className="text-gray-500 text-[10px] uppercase">2-Stage Handshake</div>
            <div className="font-bold text-white flex items-center gap-1">
              <span className={diagnostic.readPermissionPassed ? 'text-[#00FF41]' : 'text-amber-400'}>
                {diagnostic.readPermissionPassed ? 'STAGE 1 & 2 PASSED' : (diagnostic.status === 'Protected' ? 'PASSED' : 'STANDBY')}
              </span>
              <span className="text-[9px] text-gray-500 font-normal">
                {diagnostic.clockDriftMs !== 0 ? `${diagnostic.clockDriftMs}ms drift` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Architecture Details Drawer */}
      {isExpanded && (
        <div className="p-4 bg-[#080808] border-t border-[#222] space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* Stage 1: Public Gateway & Time Drift */}
            <div className="bg-[#111] p-3 border border-[#222] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[11px] text-[#D4AF37] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>STAGE 1: GATEWAY & TIME DRIFT</span>
                </span>
                <span className={`text-[9px] px-1.5 py-0.2 font-bold ${
                  Math.abs(diagnostic.clockDriftMs) < 1500 && diagnostic.status !== 'Disconnected'
                    ? 'bg-[#00FF41]/20 text-[#00FF41]'
                    : 'bg-zinc-800 text-zinc-400'
                }`}>
                  {diagnostic.clockDriftMs !== 0 ? `${diagnostic.clockDriftMs}ms` : 'STANDBY'}
                </span>
              </div>
              <p className="text-[10px] text-gray-400">
                Bitget V2 API enforces timestamp synchronization within 5000ms. Handshake confirms clock drift tolerance.
              </p>
              <div className="text-[10px] text-gray-500">
                Endpoint: <span className="text-gray-300">/api/v2/public/time</span>
              </div>
            </div>

            {/* Stage 2: Read-Only Spot Permission Scope */}
            <div className="bg-[#111] p-3 border border-[#222] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[11px] text-[#00FF41] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>STAGE 2: ZERO-WITHDRAWAL SCOPE</span>
                </span>
                <span className={`text-[9px] px-1.5 py-0.2 font-bold ${
                  diagnostic.readPermissionPassed ? 'bg-[#00FF41]/20 text-[#00FF41]' : 'bg-zinc-800 text-zinc-400'
                }`}>
                  {diagnostic.readPermissionPassed ? 'VERIFIED' : 'UNTESTED'}
                </span>
              </div>
              <p className="text-[10px] text-gray-400">
                Direct spot account permission check ensuring withdrawal authorities are completely disabled.
              </p>
              <div className="text-[10px] text-gray-500">
                Endpoint: <span className="text-gray-300">/api/v2/spot/account/info</span>
              </div>
            </div>

            {/* Stage 3: Zero-Persistence WebCrypto Layer */}
            <div className="bg-[#111] p-3 border border-[#222] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[11px] text-cyan-400 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>STAGE 3: ZERO-PERSISTENCE VAULT</span>
                </span>
                <span className="text-[9px] px-1.5 py-0.2 bg-cyan-500/20 text-cyan-400 font-bold">
                  ACTIVE
                </span>
              </div>
              <p className="text-[10px] text-gray-400">
                AES-GCM-256 ephemeral browser memory storage. Credentials scrubbed instantly on disconnect or tab close.
              </p>
              <div className="text-[10px] text-gray-500">
                Storage: <span className="text-gray-300">Transient WebCrypto Memory</span>
              </div>
            </div>

          </div>

          {/* Diagnostic Result Message if present */}
          {diagnostic.userMessage && (
            <div className={`p-2.5 border text-[11px] flex items-center justify-between ${
              diagnostic.status === 'Protected'
                ? 'bg-[#00FF41]/10 border-[#00FF41]/30 text-[#00FF41]'
                : diagnostic.status === 'Warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-zinc-900 border-[#333] text-gray-300'
            }`}>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 shrink-0" />
                <span><strong>DIAGNOSTIC STATUS:</strong> {diagnostic.userMessage}</span>
              </div>
              {diagnostic.lastCheckedAt && (
                <span className="text-[9px] text-gray-500">
                  {new Date(diagnostic.lastCheckedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
