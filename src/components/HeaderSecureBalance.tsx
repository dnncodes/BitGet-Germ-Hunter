import React, { useState, useEffect } from 'react';
import { Key, ShieldCheck, ShieldAlert, ShieldX, RefreshCw, Lock } from 'lucide-react';
import { bitgetService, fetchBitgetBalance } from '../utils/bitgetService';
import { bitgetDiagnosticService, DiagnosticDetailedState } from '../utils/bitgetDiagnosticService';
import { haptic } from '../utils/hapticFeedback';

interface HeaderSecureBalanceProps {
  onOpenApiKeyModal: () => void;
  onNavigateToBitget?: () => void;
}

export const HeaderSecureBalance: React.FC<HeaderSecureBalanceProps> = ({
  onOpenApiKeyModal,
  onNavigateToBitget
}) => {
  const [isRealAccount, setIsRealAccount] = useState<boolean>(bitgetService.getIsRealAccountActive());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [totalEquityUsd, setTotalEquityUsd] = useState<number>(bitgetService.getTotalEquityUsd());
  const [diagnostic, setDiagnostic] = useState<DiagnosticDetailedState>(bitgetDiagnosticService.getLastResult());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    const unsubService = bitgetService.subscribe(() => {
      setIsRealAccount(bitgetService.getIsRealAccountActive());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
      setTotalEquityUsd(bitgetService.getTotalEquityUsd());
    });

    const unsubDiag = bitgetDiagnosticService.subscribe(() => {
      setDiagnostic(bitgetDiagnosticService.getLastResult());
    });

    const triggerSync = async () => {
      setIsSyncing(true);
      try {
        const usdt = await fetchBitgetBalance();
        setAvailableUsdt(usdt);
        setTotalEquityUsd(bitgetService.getTotalEquityUsd());
      } catch (e) {
        console.warn('Secure header balance sync fallback:', e);
      } finally {
        setIsSyncing(false);
      }
    };

    triggerSync();

    const interval = setInterval(() => {
      fetchBitgetBalance().catch(() => {});
    }, 20000);

    return () => {
      unsubService();
      unsubDiag();
      clearInterval(interval);
    };
  }, []);

  const handleManualSync = async (e: React.MouseEvent) => {
    e.stopPropagation();
    haptic.playTerminalBlip('click');
    setIsSyncing(true);
    try {
      const usdt = await fetchBitgetBalance();
      setAvailableUsdt(usdt);
    } finally {
      setIsSyncing(false);
    }
  };

  const getStatusColorStyles = () => {
    switch (diagnostic.status) {
      case 'Protected':
        return {
          border: 'border-[#00FF41]/40 hover:border-[#00FF41]',
          bg: 'bg-[#00FF41]/10 hover:bg-[#00FF41]/15',
          text: 'text-[#00FF41]',
          icon: <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />,
          badge: 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/40',
          label: 'PROTECTED'
        };
      case 'Warning':
        return {
          border: 'border-amber-500/40 hover:border-amber-500',
          bg: 'bg-amber-500/10 hover:bg-amber-500/15',
          text: 'text-amber-400',
          icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />,
          badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
          label: 'WARN'
        };
      case 'Disconnected':
      default:
        return {
          border: 'border-[#333] hover:border-[#D4AF37]',
          bg: 'bg-[#121212] hover:bg-[#1A1A1A]',
          text: isRealAccount ? 'text-[#00FF41]' : 'text-gray-300',
          icon: <Key className="w-3.5 h-3.5 text-[#D4AF37]" />,
          badge: 'bg-zinc-800 text-zinc-400 border-zinc-700',
          label: isRealAccount ? 'LIVE' : 'DEMO'
        };
    }
  };

  const styles = getStatusColorStyles();

  return (
    <div className="flex items-center gap-1.5 font-mono text-[10px]">
      <button
        id="btn-header-secure-balance"
        onClick={() => {
          haptic.playTerminalBlip('click');
          onOpenApiKeyModal();
        }}
        className={`flex items-center space-x-2 px-2.5 py-1 border transition-all cursor-pointer ${styles.bg} ${styles.border}`}
        title={`Zero-Persistence Vault: ${diagnostic.userMessage}. Click to open Auth Gateway.`}
      >
        <div className="flex items-center gap-1">
          {styles.icon}
          <span className="text-gray-400 font-bold uppercase hidden lg:inline">BITGET:</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={`font-bold ${isRealAccount ? 'text-[#00FF41]' : 'text-white'}`}>
            ${availableUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
          </span>

          <span className={`text-[8px] font-bold px-1 py-0.2 border uppercase ${styles.badge}`}>
            {styles.label}
          </span>
        </div>

        <span
          role="button"
          tabIndex={0}
          onClick={handleManualSync}
          className="p-0.5 text-gray-500 hover:text-white transition-colors"
          title="Refresh encrypted real-time balance"
        >
          <RefreshCw className={`w-2.5 h-2.5 ${isSyncing ? 'animate-spin text-[#00FF41]' : ''}`} />
        </span>
      </button>
    </div>
  );
};
