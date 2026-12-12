import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Zap, 
  Activity, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Lock, 
  ExternalLink,
  ChevronDown,
  Key
} from 'lucide-react';
import { bitgetService } from '../utils/bitgetService';
import { BitgetConnectionStatus } from '../types/bitget';

interface BitgetConnectionStatusIndicatorProps {
  onNavigateToBitget?: () => void;
  onOpenApiKeyModal?: () => void;
  compact?: boolean;
}

export const BitgetConnectionStatusIndicator: React.FC<BitgetConnectionStatusIndicatorProps> = ({
  onNavigateToBitget,
  onOpenApiKeyModal,
  compact = false
}) => {
  const [status, setStatus] = useState<BitgetConnectionStatus>(bitgetService.getConnectionStatus());
  const [isPinging, setIsPinging] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [timeAgo, setTimeAgo] = useState<string>('just now');

  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setStatus(bitgetService.getConnectionStatus());
    });
    return unsub;
  }, []);

  // Update time ago string every 3 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      const diffSec = Math.floor((Date.now() - status.lastChecked) / 1000);
      if (diffSec < 5) {
        setTimeAgo('just now');
      } else if (diffSec < 60) {
        setTimeAgo(`${diffSec}s ago`);
      } else {
        setTimeAgo(`${Math.floor(diffSec / 60)}m ago`);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [status.lastChecked]);

  const handleManualPing = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsPinging(true);
    await bitgetService.pingConnection();
    setTimeout(() => {
      setIsPinging(false);
    }, 400);
  };

  const getStatusColor = () => {
    if (isPinging || status.status === 'checking') return 'text-yellow-400 bg-yellow-400/10 border-yellow-500/40';
    if (status.status === 'connected') return 'text-[#00FF41] bg-[#00FF41]/10 border-[#00FF41]/40';
    if (status.status === 'sandbox') return 'text-[#D4AF37] bg-[#D4AF37]/10 border-[#D4AF37]/40';
    return 'text-red-400 bg-red-400/10 border-red-500/40';
  };

  const getStatusDot = () => {
    if (isPinging || status.status === 'checking') {
      return <div className="w-2 h-2 rounded-full bg-yellow-400 animate-ping shrink-0" />;
    }
    if (status.status === 'connected') {
      return (
        <div className="relative flex items-center justify-center shrink-0">
          <div className="w-2 h-2 rounded-full bg-[#00FF41]" />
          <div className="absolute w-2.5 h-2.5 rounded-full bg-[#00FF41]/40 animate-ping" />
        </div>
      );
    }
    if (status.status === 'sandbox') {
      return <div className="w-2 h-2 rounded-full bg-[#D4AF37] shrink-0" />;
    }
    return <div className="w-2 h-2 rounded-full bg-red-500 shrink-0" />;
  };

  const getStatusLabel = () => {
    if (isPinging || status.status === 'checking') return 'PINGING...';
    if (status.status === 'connected') return compact ? 'LIVE' : 'LIVE ACTIVE';
    if (status.status === 'sandbox') return 'SANDBOX';
    if (status.status === 'error') return 'ERROR';
    return 'OFFLINE';
  };

  return (
    <div className="relative font-mono text-xs inline-block shrink-0">
      {/* Indicator Pill */}
      <button
        id="btn-header-bitget-status"
        type="button"
        onClick={() => setShowDropdown(!showDropdown)}
        className={`flex items-center space-x-1 sm:space-x-1.5 ${compact ? 'px-1.5 py-1 text-[9px]' : 'px-2 py-1 text-[10px]'} border transition-all cursor-pointer hover:brightness-110 shrink-0 ${getStatusColor()} ${
          showDropdown ? 'ring-1 ring-[#00FF41]/50' : ''
        }`}
        title="Bitget REST API V2 Connection Status & Clock Sync (Click for diagnostics)"
      >
        {getStatusDot()}
        {!compact && <span className="text-gray-400 text-[10px] uppercase font-bold hidden sm:inline">BITGET:</span>}
        <span className="font-bold text-[9px] sm:text-[10px] tracking-tight">{getStatusLabel()}</span>
        
        {status.latencyMs > 0 && !compact && (
          <span className="text-[9px] opacity-75 hidden md:inline">
            ({status.latencyMs}ms)
          </span>
        )}

        <ChevronDown className={`w-2.5 h-2.5 opacity-60 transition-transform ${showDropdown ? 'rotate-180' : ''}`} />
      </button>

      {/* Diagnostics Dropdown Popover */}
      {showDropdown && (
        <>
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setShowDropdown(false)} 
          />
          <div 
            id="bitget-status-popover"
            className="absolute right-0 mt-1.5 w-[calc(100vw-1.5rem)] max-w-xs sm:w-80 bg-[#0F0F0F] border border-[#333] shadow-2xl p-3 sm:p-3.5 z-50 space-y-3 font-mono text-xs rounded-none animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#222] pb-2">
              <div className="flex items-center space-x-1.5">
                <Zap className="w-3.5 h-3.5 text-[#00FF41] fill-[#00FF41]" />
                <span className="font-bold text-white uppercase text-[11px]">Bitget API Telemetry</span>
              </div>
              <button
                id="btn-popover-ping-bitget"
                type="button"
                onClick={handleManualPing}
                disabled={isPinging}
                className="px-2 py-0.5 bg-[#1C1C1C] hover:bg-[#282828] text-gray-300 hover:text-white border border-[#333] text-[9px] flex items-center space-x-1 disabled:opacity-50"
                title="Send active ping to Bitget API"
              >
                <RefreshCw className={`w-2.5 h-2.5 ${isPinging ? 'animate-spin text-[#00FF41]' : ''}`} />
                <span>{isPinging ? 'Pinging...' : 'Ping Now'}</span>
              </button>
            </div>

            {/* Status Summary */}
            <div className="bg-black p-2.5 border border-[#222] space-y-1.5 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Connection State:</span>
                <span className={`font-bold uppercase ${
                  status.status === 'connected' ? 'text-[#00FF41]' :
                  status.status === 'sandbox' ? 'text-[#D4AF37]' :
                  status.status === 'checking' ? 'text-yellow-400' : 'text-red-400'
                }`}>
                  {status.status === 'connected' ? '● Live V2 Active' :
                   status.status === 'sandbox' ? '● Sandbox Verified' :
                   status.status === 'checking' ? '● Pinging Node...' : '● Disconnected'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Target Environment:</span>
                <span className="text-white font-bold uppercase">{status.environment === 'live' ? 'Live Spot V2' : 'Demo Sandbox'}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Round-Trip Latency:</span>
                <span className="text-[#00FF41] font-bold">{status.latencyMs} ms</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Anti-Replay Clock Drift:</span>
                <span className="text-white">
                  {status.clientServerDriftMs !== undefined ? `${status.clientServerDriftMs} ms` : 'Synced'}
                  <span className="text-gray-500 text-[9px] ml-1">(&lt;5000ms tol)</span>
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Last Verified:</span>
                <span className="text-gray-400 text-[10px]">{timeAgo}</span>
              </div>
            </div>

            {/* Security Guarantee */}
            <div className="p-2 bg-[#00FF41]/5 border border-[#00FF41]/20 flex items-start space-x-2 text-[10px] text-gray-300">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41] shrink-0 mt-0.5" />
              <span>
                <strong>Zero-Withdrawal Hardening:</strong> API key has read + spot trade permissions only. HMAC-SHA256 signature nonces enforced.
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center space-x-2 pt-1">
              {onOpenApiKeyModal && (
                <button
                  id="btn-popover-open-keys"
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    onOpenApiKeyModal();
                  }}
                  className="flex-1 py-1.5 bg-[#1C1C1C] hover:bg-[#282828] text-white border border-[#333] hover:border-[#00FF41] font-bold text-[10px] flex items-center justify-center space-x-1 transition-all"
                >
                  <Key className="w-3 h-3 text-[#D4AF37]" />
                  <span>MANAGE KEYS</span>
                </button>
              )}

              {onNavigateToBitget && (
                <button
                  id="btn-popover-open-terminal"
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    onNavigateToBitget();
                  }}
                  className="flex-1 py-1.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-[10px] flex items-center justify-center space-x-1 transition-all"
                >
                  <Zap className="w-3 h-3 fill-black" />
                  <span>TRADE TERMINAL</span>
                </button>
              )}
            </div>

          </div>
        </>
      )}
    </div>
  );
};
