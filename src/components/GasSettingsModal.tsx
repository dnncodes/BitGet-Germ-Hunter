import React, { useState, useEffect } from 'react';
import { 
  Fuel, 
  Settings, 
  ShieldAlert, 
  Check, 
  RotateCcw, 
  X, 
  Sliders, 
  AlertTriangle, 
  Sparkles, 
  TrendingDown, 
  Volume2, 
  VolumeX, 
  Info,
  Layers,
  ArrowRight
} from 'lucide-react';
import { gasSettingsService, GasAlertSettings, DEFAULT_GAS_SETTINGS } from '../utils/gasSettings';
import { calculateGasEstimate } from '../utils/gasEstimator';

interface GasSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESET_TIERS = [
  {
    name: 'L2 Pure Alpha ($0.50)',
    value: 0.50,
    desc: 'For Base, Arbitrum, OP micro-trades (<$100). Alerts on any non-L2 fee spike.',
    badge: 'Ultra Low Friction'
  },
  {
    name: 'DeFi Balanced ($1.50)',
    value: 1.50,
    desc: 'Balanced for multi-chain and Solana/BSC bridging activities.',
    badge: 'Standard'
  },
  {
    name: 'Long-Term Germs Analyst Default ($3.50)',
    value: 3.50,
    desc: 'Quantitatively calibrated for $250-$1,500 position entries. Max friction <1.4% of capital.',
    badge: 'Analyst Recommended',
    recommended: true
  },
  {
    name: 'Mainnet High Tolerance ($7.00)',
    value: 7.00,
    desc: 'Permits standard L1 Ethereum swaps during normal congestion hours.',
    badge: 'L1 Tolerant'
  },
  {
    name: 'Whale Momentum ($15.00)',
    value: 15.00,
    desc: 'For high-volatility breakout entries where execution priority beats fee cost.',
    badge: 'High Speed'
  }
];

const MONITORED_CHAINS = ['Base', 'Ethereum', 'Arbitrum', 'Optimism', 'Solana', 'Polygon', 'BSC', 'Avalanche'];

export const GasSettingsModal: React.FC<GasSettingsModalProps> = ({ isOpen, onClose }) => {
  const [settings, setSettings] = useState<GasAlertSettings>(gasSettingsService.getSettings());
  const [customValue, setCustomValue] = useState<string>(settings.maxGasFeeUsdThreshold.toString());
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showAnalystNotes, setShowAnalystNotes] = useState(false);

  useEffect(() => {
    const unsub = gasSettingsService.subscribe((newSettings) => {
      setSettings(newSettings);
      setCustomValue(newSettings.maxGasFeeUsdThreshold.toString());
    });
    return unsub;
  }, []);

  if (!isOpen) return null;

  const handlePresetSelect = (val: number) => {
    setCustomValue(val.toString());
    gasSettingsService.updateSettings({ maxGasFeeUsdThreshold: val });
    flashSaved();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(customValue);
    if (!isNaN(num) && num > 0) {
      gasSettingsService.updateSettings({ maxGasFeeUsdThreshold: Number(num.toFixed(2)) });
      flashSaved();
    }
  };

  const handleToggleAlerts = () => {
    const updated = !settings.enableGasAlerts;
    gasSettingsService.updateSettings({ enableGasAlerts: updated });
    flashSaved();
  };

  const handleToggleSound = () => {
    const updated = !settings.alertSoundEnabled;
    gasSettingsService.updateSettings({ alertSoundEnabled: updated });
    flashSaved();
  };

  const handleResetDefault = () => {
    gasSettingsService.resetToAnalystDefault();
    setCustomValue(DEFAULT_GAS_SETTINGS.maxGasFeeUsdThreshold.toString());
    flashSaved();
  };

  const flashSaved = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <div 
      id="modal-gas-settings-backdrop"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div 
        id="modal-gas-settings-container"
        className="bg-[#0E0E0E] border border-[#333] max-w-2xl w-full p-5 sm:p-6 shadow-2xl relative font-mono text-xs max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#222] pb-3 mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-[#D4AF37]">
              <Fuel className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white font-sans uppercase tracking-wider">
                  Network Gas Fee Alert & Friction Settings
                </h3>
                {savedSuccess && (
                  <span className="text-[10px] px-2 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold border border-[#00FF41]/40 flex items-center gap-1 animate-fadeIn">
                    <Check className="w-2.5 h-2.5" /> SAVED
                  </span>
                )}
              </div>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Define maximum acceptable gas fee per swap before triggering trade helper warnings.
              </p>
            </div>
          </div>

          <button 
            id="btn-close-gas-settings"
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Senior Digital Product Analyst Recommendation Banner */}
        <div className="mb-5 bg-[#141414] border border-[#D4AF37]/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-sm">💎</span>
              <span className="text-[11px] font-bold text-[#D4AF37] uppercase">
                Senior Long-Term Germs Analyst Calibration
              </span>
            </div>
            <button
              onClick={() => setShowAnalystNotes(!showAnalystNotes)}
              className="text-[10px] text-gray-400 hover:text-white underline"
            >
              {showAnalystNotes ? 'Hide Thesis' : 'Read Methodology'}
            </button>
          </div>

          <p className="text-[11px] text-gray-300 leading-relaxed">
            Analyst standard threshold is set to <strong className="text-[#00FF41]">$3.50 USD</strong>. 
            On a typical micro-cap asymmetric allocation of $250–$1,500, a fee &gt;$3.50 represents &gt;1.4% immediate frictional slippage loss.
          </p>

          {showAnalystNotes && (
            <div className="mt-2.5 pt-2.5 border-t border-[#262626] text-[10px] text-gray-400 space-y-2 bg-black/50 p-2.5">
              <div>
                <strong className="text-white">1. Quantitative Risk Model:</strong> On Layer-2s (Base, Arbitrum), swap fees are ~$0.01 - $0.08. 
                A spike above $3.50 indicates extreme congestion or an unintended L1 routing.
              </div>
              <div>
                <strong className="text-white">2. Execution Discipline:</strong> Forcing a subtle warning when gas exceeds $3.50 prevents FOMO entry at peak network congestion, saving significant capital over a 20-gem portfolio cycle.
              </div>
            </div>
          )}
        </div>

        {/* Global Alert Toggle & Threshold Input */}
        <div className="space-y-4 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-black border border-[#222]">
            <div>
              <div className="text-white font-bold text-xs">Enable Gas Threshold Warnings</div>
              <div className="text-[10px] text-gray-400">
                Trigger amber warning in trade helper tooltips when estimated swap fee exceeds limit.
              </div>
            </div>
            <button
              id="btn-toggle-gas-alerts"
              type="button"
              onClick={handleToggleAlerts}
              className={`px-3 py-1.5 font-bold text-xs border transition-all ${
                settings.enableGasAlerts
                  ? 'bg-[#00FF41] text-black border-[#00FF41]'
                  : 'bg-[#1F1F1F] text-gray-400 border-[#444]'
              }`}
            >
              {settings.enableGasAlerts ? 'ENABLED [ON]' : 'DISABLED [OFF]'}
            </button>
          </div>

          {/* Numerical Limit Setting */}
          <div className="p-3.5 bg-black border border-[#222] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-gray-300 font-bold">CURRENT ALERT THRESHOLD:</span>
              <span className="text-base font-bold text-[#00FF41]">
                ${settings.maxGasFeeUsdThreshold.toFixed(2)} USD
              </span>
            </div>

            <form onSubmit={handleCustomSubmit} className="flex items-center space-x-2">
              <div className="relative flex-1">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 font-bold">$</span>
                <input
                  id="input-gas-threshold-usd"
                  type="number"
                  step="0.10"
                  min="0.01"
                  max="100.00"
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  className="w-full bg-[#141414] border border-[#333] focus:border-[#D4AF37] px-6 py-2 text-white font-mono text-xs focus:outline-none"
                  placeholder="3.50"
                />
              </div>
              <button
                type="submit"
                id="btn-save-gas-threshold"
                className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold font-mono text-xs transition-all flex items-center space-x-1"
              >
                <span>APPLY</span>
              </button>
            </form>
          </div>
        </div>

        {/* Quick Calibration Presets */}
        <div className="mb-5 space-y-2">
          <div className="text-[10px] text-gray-400 uppercase tracking-wider flex items-center justify-between">
            <span>CALIBRATION PRESETS:</span>
            <button
              onClick={handleResetDefault}
              className="text-[#D4AF37] hover:underline flex items-center space-x-1"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset Analyst Default ($3.50)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PRESET_TIERS.map((tier) => {
              const isSelected = Math.abs(settings.maxGasFeeUsdThreshold - tier.value) < 0.001;
              return (
                <button
                  key={tier.name}
                  type="button"
                  onClick={() => handlePresetSelect(tier.value)}
                  className={`p-2.5 text-left border transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#1C1A10] border-[#D4AF37] shadow-[0_0_10px_rgba(212,175,55,0.15)]'
                      : 'bg-[#121212] border-[#262626] hover:border-[#444]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-white text-[11px]">{tier.name}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 font-bold ${
                      tier.recommended
                        ? 'bg-[#D4AF37] text-black'
                        : isSelected
                          ? 'bg-[#00FF41]/20 text-[#00FF41]'
                          : 'bg-[#222] text-gray-400'
                    }`}>
                      {tier.badge}
                    </span>
                  </div>
                  <p className="text-[9px] text-gray-400 leading-snug">{tier.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Real-time Chain Simulation Against Active Limit */}
        <div className="mb-5 bg-black border border-[#222] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-gray-400 uppercase font-bold">
              LIVE SIMULATION ACROSS NETWORKS (vs. ${settings.maxGasFeeUsdThreshold.toFixed(2)} Limit)
            </span>
            <span className="text-gray-500">EIP-1559 Oracle</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MONITORED_CHAINS.map((chain) => {
              const est = calculateGasEstimate(chain);
              const isExceeded = settings.enableGasAlerts && est.swapFeeUsd > settings.maxGasFeeUsdThreshold;
              return (
                <div 
                  key={chain}
                  className={`p-2 border text-[10px] ${
                    isExceeded 
                      ? 'bg-amber-950/20 border-amber-500/50' 
                      : 'bg-[#141414] border-[#262626]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-bold text-white">{chain}</span>
                    {isExceeded ? (
                      <span className="text-amber-400 font-bold text-[9px] flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" /> EXCEEDS
                      </span>
                    ) : (
                      <span className="text-[#00FF41] text-[9px]">SAFE</span>
                    )}
                  </div>
                  <div className="text-gray-400 text-[10px]">
                    ~${est.swapFeeUsd.toFixed(est.swapFeeUsd < 0.01 ? 4 : 2)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-[#222]">
          <div className="text-[10px] text-gray-500">
            Settings auto-saved to local browser cache.
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-white border border-[#444] font-bold text-xs"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
};
