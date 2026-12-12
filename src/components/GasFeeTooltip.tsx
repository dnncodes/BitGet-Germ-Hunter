import React, { useState, useEffect, useRef } from 'react';
import { 
  Fuel, 
  RefreshCw, 
  Zap, 
  Clock, 
  ShieldCheck, 
  Info, 
  CheckCircle2, 
  ChevronDown, 
  AlertTriangle, 
  SlidersHorizontal,
  Flame
} from 'lucide-react';
import { getEstimatedGasFee, GasEstimate } from '../utils/gasEstimator';
import { gasSettingsService, GasAlertSettings } from '../utils/gasSettings';
import { GasSettingsModal } from './GasSettingsModal';

interface GasFeeTooltipProps {
  chain: string;
  className?: string;
  size?: 'sm' | 'md' | 'compact';
  showLabel?: boolean;
  onOpenSettings?: () => void;
}

export const GasFeeTooltip: React.FC<GasFeeTooltipProps> = ({
  chain = 'Base',
  className = '',
  size = 'sm',
  showLabel = true,
  onOpenSettings
}) => {
  const [estimate, setEstimate] = useState<GasEstimate | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [settings, setSettings] = useState<GasAlertSettings>(gasSettingsService.getSettings());
  const [showLocalSettingsModal, setShowLocalSettingsModal] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Subscribe to gas settings changes (user-defined threshold, alert toggles)
  useEffect(() => {
    const unsubscribe = gasSettingsService.subscribe((updated) => {
      setSettings(updated);
    });
    return unsubscribe;
  }, []);

  const fetchGas = async () => {
    setIsLoading(true);
    try {
      const data = await getEstimatedGasFee(chain);
      setEstimate(data);
    } catch (e) {
      console.error('Failed to fetch gas estimate:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGas();
    // Auto-refresh gas every 25 seconds
    const interval = setInterval(fetchGas, 25000);
    return () => clearInterval(interval);
  }, [chain]);

  // Click outside to close on mobile
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const feeUsd = estimate ? estimate.swapFeeUsd : 0.03;
  const isL2 = estimate ? estimate.isLayer2 : true;
  const nativeSymbol = estimate ? estimate.nativeSymbol : 'ETH';

  // Check if gas exceeds the user-defined limit
  const isThresholdExceeded = Boolean(
    settings.enableGasAlerts && feeUsd > settings.maxGasFeeUsdThreshold
  );

  // Format fee label
  const feeDisplay = feeUsd < 0.01 
    ? '<$0.01' 
    : feeUsd < 1 
      ? `$${feeUsd.toFixed(2)}` 
      : `$${feeUsd.toFixed(2)}`;

  // Color coding based on user threshold and standard fee tiers
  const colorClass = isThresholdExceeded
    ? 'text-amber-400 border-amber-500/80 bg-amber-950/40 hover:bg-amber-900/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
    : feeUsd < 0.10
      ? 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10 hover:bg-[#00FF41]/20'
      : feeUsd < 2.00
        ? 'text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20'
        : 'text-orange-400 border-orange-500/40 bg-orange-950/30 hover:bg-orange-900/40';

  const handleOpenSettingsModal = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenSettings) {
      onOpenSettings();
    } else {
      setShowLocalSettingsModal(true);
    }
  };

  return (
    <>
      <div className={`relative inline-block ${className}`} ref={tooltipRef}>
        {/* Trigger Badge Button */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          onMouseEnter={() => setIsOpen(true)}
          className={`flex items-center space-x-1 font-mono transition-all border rounded-none cursor-pointer select-none ${colorClass} ${
            size === 'compact' 
              ? 'px-1.5 py-0.5 text-[9px]' 
              : size === 'sm' 
                ? 'px-2 py-0.5 text-[10px]' 
                : 'px-2.5 py-1 text-xs'
          }`}
          title={
            isThresholdExceeded
              ? `⚠️ Gas fee (~${feeDisplay}) exceeds your alert limit ($${settings.maxGasFeeUsdThreshold.toFixed(2)})`
              : 'View Estimated Network Gas & Transaction Fees'
          }
          aria-label="Gas Fee Estimate"
        >
          {isThresholdExceeded ? (
            <span className="relative flex items-center">
              <Flame className="w-3 h-3 shrink-0 text-amber-400 animate-pulse" />
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute -top-0.5 -right-0.5"></span>
            </span>
          ) : (
            <Fuel className={`w-3 h-3 shrink-0 ${isLoading ? 'animate-pulse' : ''}`} />
          )}

          {showLabel && (
            <span className={isThresholdExceeded ? 'font-bold text-amber-300' : ''}>
              ~{feeDisplay}
            </span>
          )}

          <span className="text-[8px] opacity-75 uppercase font-sans">
            {isThresholdExceeded ? 'HIGH GAS' : 'GAS'}
          </span>
          <ChevronDown className="w-2.5 h-2.5 opacity-60 ml-0.5" />
        </button>

        {/* Popover / Tooltip Content */}
        {isOpen && (
          <div 
            onMouseLeave={() => setIsOpen(false)}
            className="absolute right-0 sm:left-0 sm:right-auto bottom-full mb-2 w-72 sm:w-84 bg-[#0D0D0D] border border-[#333] shadow-2xl p-3 z-50 text-left font-mono animate-fadeIn"
            style={{ 
              boxShadow: isThresholdExceeded 
                ? '0 10px 30px rgba(0,0,0,0.9), 0 0 15px rgba(245,158,11,0.25)' 
                : '0 10px 30px rgba(0,0,0,0.8), 0 0 15px rgba(212,175,55,0.1)' 
            }}
          >
            {/* Tooltip Header */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#222]">
              <div className="flex items-center space-x-1.5">
                <Fuel className={`w-3.5 h-3.5 ${isThresholdExceeded ? 'text-amber-400' : 'text-[#D4AF37]'}`} />
                <span className="text-white font-bold text-xs">Gas Fee Estimator</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="text-[9px] px-1.5 py-0.5 bg-[#1A1A1A] text-gray-400 border border-[#333]">
                  {estimate?.chain || chain}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fetchGas();
                  }}
                  className="p-1 text-gray-400 hover:text-white transition-colors"
                  title="Refresh live gas price"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-[#D4AF37]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenSettingsModal}
                  className="p-1 text-gray-400 hover:text-[#D4AF37] transition-colors"
                  title="Configure user gas fee limit threshold in settings"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Subtle High-Gas Threshold Warning Banner */}
            {isThresholdExceeded && (
              <div 
                id="warning-gas-threshold-exceeded"
                className="mb-2.5 p-2 bg-amber-950/30 border border-amber-500/60 text-amber-200 text-[10px] space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-amber-300">
                  <div className="flex items-center space-x-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>GAS EXCEEDS LIMIT (~${feeUsd.toFixed(2)} &gt; ${settings.maxGasFeeUsdThreshold.toFixed(2)})</span>
                  </div>
                </div>
                <p className="text-[9px] text-amber-200/90 leading-tight">
                  High friction alert: Gas fee may dilute initial entry ROI on smaller position sizes ($250–$500). Consider executing during low-congestion windows or routing on L2.
                </p>
                <div className="pt-1 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleOpenSettingsModal}
                    className="text-[9px] font-bold text-[#D4AF37] hover:underline flex items-center space-x-1"
                  >
                    <span>⚙️ Adjust Limit (${settings.maxGasFeeUsdThreshold.toFixed(2)})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Core Estimates Breakdown */}
            <div className="space-y-1.5 text-xs">
              {/* Swap Execution Fee */}
              <div className="flex items-center justify-between p-1.5 bg-[#141414] border border-[#222]">
                <div className="flex items-center space-x-1.5">
                  <Zap className="w-3 h-3 text-[#00FF41]" />
                  <span className="text-gray-300 text-[11px]">Uniswap Swap Fee</span>
                </div>
                <div className="text-right">
                  <div className={`font-bold text-[11px] ${isThresholdExceeded ? 'text-amber-400' : 'text-[#00FF41]'}`}>
                    ~${estimate?.swapFeeUsd.toFixed(estimate.swapFeeUsd < 0.01 ? 4 : 2)} USD
                  </div>
                  <div className="text-gray-500 text-[9px]">
                    {estimate?.swapFeeNative} {nativeSymbol}
                  </div>
                </div>
              </div>

              {/* Token Approval Fee */}
              <div className="flex items-center justify-between p-1.5 bg-[#141414] border border-[#222]">
                <div className="flex items-center space-x-1.5">
                  <ShieldCheck className="w-3 h-3 text-[#D4AF37]" />
                  <span className="text-gray-300 text-[11px]">Token Approve (1-time)</span>
                </div>
                <div className="text-right">
                  <div className="text-gray-300 font-bold text-[11px]">
                    ~${estimate?.approveFeeUsd.toFixed(estimate.approveFeeUsd < 0.01 ? 4 : 2)} USD
                  </div>
                  <div className="text-gray-500 text-[9px]">
                    {estimate?.approveFeeNative} {nativeSymbol}
                  </div>
                </div>
              </div>

              {/* Network Speed & Congestion */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                <div className="bg-black p-1.5 border border-[#222]">
                  <span className="text-gray-500 block text-[9px]">BASE FEE / GWEI</span>
                  <span className="text-white font-bold">{estimate?.totalGwei} Gwei</span>
                </div>
                <div className="bg-black p-1.5 border border-[#222]">
                  <span className="text-gray-500 block text-[9px]">EST. CONFIRMATION</span>
                  <span className="text-[#00FF41] font-bold flex items-center space-x-1">
                    <Clock className="w-2.5 h-2.5" />
                    <span>~{estimate?.confirmationTimeSec}s ({estimate?.congestion})</span>
                  </span>
                </div>
              </div>

              {/* Layer 2 Blob Space Savings Note */}
              {isL2 && estimate?.savingsVsMainnetPct && (
                <div className="p-1.5 bg-[#00FF41]/5 border border-[#00FF41]/20 text-[10px] text-gray-300 flex items-start space-x-1.5">
                  <CheckCircle2 className="w-3 h-3 text-[#00FF41] shrink-0 mt-0.5" />
                  <span>
                    L2 Blob Space active: <strong className="text-[#00FF41]">{estimate.savingsVsMainnetPct}% cheaper</strong> than Ethereum L1 Mainnet.
                  </span>
                </div>
              )}
            </div>

            {/* Footer Oracle Metadata & Quick Limit Link */}
            <div className="mt-2 pt-1.5 border-t border-[#222] flex items-center justify-between text-[8px] text-gray-500">
              <span>{estimate?.source}</span>
              <button 
                type="button" 
                onClick={handleOpenSettingsModal}
                className="text-gray-400 hover:text-white underline cursor-pointer"
              >
                Limit: ${settings.maxGasFeeUsdThreshold.toFixed(2)} USD
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Embedded Gas Settings Modal */}
      {showLocalSettingsModal && (
        <GasSettingsModal
          isOpen={showLocalSettingsModal}
          onClose={() => setShowLocalSettingsModal(false)}
        />
      )}
    </>
  );
};

