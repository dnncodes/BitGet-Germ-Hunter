import React, { useState, useEffect } from 'react';
import { GoldenGerm } from '../types';
import { 
  Bell, 
  BellRing, 
  Plus, 
  Trash2, 
  Check, 
  AlertTriangle, 
  TrendingUp, 
  TrendingDown, 
  Volume2, 
  X,
  Play,
  RotateCcw,
  Zap,
  Radio,
  Sliders
} from 'lucide-react';
import { priceAlertService, PriceAlertItem } from '../utils/priceAlertService';
import { haptic } from '../utils/hapticFeedback';

interface PriceAlertManagerProps {
  gem: GoldenGerm;
  onClose: () => void;
  isOpen?: boolean;
}

export const PriceAlertManager: React.FC<PriceAlertManagerProps> = ({ 
  gem, 
  onClose,
  isOpen = true
}) => {
  const [alerts, setAlerts] = useState<PriceAlertItem[]>(() => {
    return priceAlertService.getAlertsForToken(gem.ticker);
  });

  const [inputPrice, setInputPrice] = useState<string>(
    (gem.current_price * 1.2).toFixed(gem.current_price < 0.01 ? 6 : 4)
  );
  const [inputCondition, setInputCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [inputLabel, setInputLabel] = useState<string>('Momentum Breakout Target');
  const [testNotification, setTestNotification] = useState<string | null>(null);

  useEffect(() => {
    const unsub = priceAlertService.subscribe(() => {
      setAlerts(priceAlertService.getAlertsForToken(gem.ticker));
    });
    return unsub;
  }, [gem.ticker]);

  if (!isOpen) return null;

  const handleAddAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(inputPrice);
    if (isNaN(priceNum) || priceNum <= 0) return;

    priceAlertService.addAlert({
      tokenTicker: gem.ticker,
      targetPrice: priceNum,
      condition: inputCondition,
      label: inputLabel.trim() || (inputCondition === 'ABOVE' ? `Price rises above $${priceNum}` : `Price drops below $${priceNum}`),
      enabled: true
    });

    setInputLabel('Custom Target Alert');
    haptic.triggerVisualFlash('price-alert-modal-card', 'success');
  };

  const handleToggleAlert = (id: string) => {
    priceAlertService.toggleAlert(id);
  };

  const handleDeleteAlert = (id: string) => {
    priceAlertService.deleteAlert(id);
  };

  const handleResetTrigger = (id: string) => {
    priceAlertService.resetTriggered(id);
  };

  const handleTriggerTest = (alert: PriceAlertItem) => {
    priceAlertService.simulateTrigger(alert.id);
    const message = `🔔 SIMULATED SURGE: $${gem.ticker} hit $${alert.targetPrice} (${alert.label})!`;
    setTestNotification(message);
    setTimeout(() => setTestNotification(null), 4000);
  };

  const applyPreset = (price: number, condition: 'ABOVE' | 'BELOW', label: string) => {
    setInputPrice(price.toString());
    setInputCondition(condition);
    setInputLabel(label);
    haptic.playTerminalBlip('click');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        id="price-alert-modal-card"
        className="bg-[#0D0D0D] border border-[#D4AF37] p-5 shadow-2xl font-mono text-xs text-gray-200 space-y-4 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
      >
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 bg-[#D4AF37] text-black flex items-center justify-center font-bold">
              <BellRing className="w-4 h-4 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-white font-bold text-sm uppercase tracking-wider">
                  PRICE ALERT & THRESHOLD MONITOR: ${gem.ticker}
                </h3>
                <span className="px-1.5 py-0.2 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[9px] font-bold">
                  SURVEILLANCE ACTIVE
                </span>
              </div>
              <span className="text-[10px] text-gray-400">
                CURRENT LIVE ON-CHAIN PRICE: <strong className="text-[#D4AF37] text-xs">${gem.current_price < 0.01 ? gem.current_price.toFixed(6) : gem.current_price.toFixed(4)}</strong>
              </span>
            </div>
          </div>

          <button 
            id="btn-close-price-alerts-modal"
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white border border-transparent hover:border-[#444] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Simulated Alert Toast Banner */}
        {testNotification && (
          <div className="p-3 bg-[#141414] border-2 border-[#00FF41] text-[#00FF41] flex items-center justify-between animate-in zoom-in-95 duration-150 shadow-[0_0_20px_rgba(0,255,65,0.3)]">
            <div className="flex items-center space-x-2">
              <Volume2 className="w-4 h-4 text-[#00FF41] animate-pulse shrink-0" />
              <span className="text-xs font-bold">{testNotification}</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.5 bg-[#00FF41] text-black font-bold uppercase">
              VISUAL PULSE DISPATCHED
            </span>
          </div>
        )}

        {/* Configure New Alert Form */}
        <form onSubmit={handleAddAlert} className="space-y-3 bg-[#141414] p-3.5 border border-[#333]">
          <div className="flex items-center justify-between text-[10px] text-[#D4AF37] font-bold uppercase tracking-wider">
            <span>+ CONFIGURE TARGET PRICE THRESHOLD</span>
            <span className="text-gray-500 font-normal">REAL-TIME BACKGROUND EVALUATION</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            
            <div className="sm:col-span-4">
              <label className="block text-[9px] text-gray-400 uppercase mb-1">TRIGGER CONDITION</label>
              <select
                id="select-alert-condition"
                value={inputCondition}
                onChange={(e) => setInputCondition(e.target.value as 'ABOVE' | 'BELOW')}
                className="w-full px-2.5 py-2 bg-black border border-[#444] text-white focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="ABOVE">PRICE RISES ABOVE (≥)</option>
                <option value="BELOW">PRICE DROPS BELOW (≤)</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[9px] text-gray-400 uppercase mb-1">TARGET PRICE ($ USD)</label>
              <input
                id="input-alert-target-price"
                type="number"
                step="any"
                value={inputPrice}
                onChange={(e) => setInputPrice(e.target.value)}
                placeholder="e.g. 1.85"
                className="w-full px-2.5 py-2 bg-black border border-[#444] text-white focus:outline-none focus:border-[#D4AF37] font-bold"
                required
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[9px] text-gray-400 uppercase mb-1">ALERT LABEL / OBJECTIVE</label>
              <input
                id="input-alert-label"
                type="text"
                value={inputLabel}
                onChange={(e) => setInputLabel(e.target.value)}
                placeholder="e.g. Breakout Target"
                className="w-full px-2.5 py-2 bg-black border border-[#444] text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5 pt-1">
            <div className="text-[9px] text-gray-500 uppercase">1-CLICK TECHNICAL TARGET PRESETS:</div>
            <div className="flex items-center space-x-1.5 flex-wrap gap-y-1 text-[10px]">
              <button
                type="button"
                id="btn-preset-surge"
                onClick={() => applyPreset(Number((gem.current_price * 1.15).toFixed(gem.current_price < 0.01 ? 6 : 4)), 'ABOVE', '+15% Momentum Surge')}
                className="px-2 py-1 bg-black border border-[#333] hover:border-[#D4AF37] text-gray-300 transition-colors"
              >
                [+15% Surge]
              </button>
              
              <button
                type="button"
                id="btn-preset-resistance"
                onClick={() => applyPreset(gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.resistance, 'ABOVE', `Resistance Test ($${gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.resistance})`)}
                className="px-2 py-1 bg-black border border-[#333] hover:border-[#00FF41] text-[#00FF41] transition-colors"
              >
                [Resistance: ${gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.resistance}]
              </button>

              <button
                type="button"
                id="btn-preset-2x-tp"
                onClick={() => applyPreset(Number((gem.current_price * 2.0).toFixed(gem.current_price < 0.01 ? 6 : 4)), 'ABOVE', '2x Take-Profit Level')}
                className="px-2 py-1 bg-black border border-[#333] hover:border-[#D4AF37] text-[#D4AF37] transition-colors"
              >
                [2x Take-Profit]
              </button>

              <button
                type="button"
                id="btn-preset-support"
                onClick={() => applyPreset(gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.support, 'BELOW', `Support Test ($${gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.support})`)}
                className="px-2 py-1 bg-black border border-[#333] hover:border-yellow-500 text-yellow-400 transition-colors"
              >
                [Support: ${gem.QUANTITATIVE_ANALYSIS.technical_analysis.key_levels.support}]
              </button>

              <button
                type="button"
                id="btn-preset-stoploss"
                onClick={() => applyPreset(Number((gem.current_price * 0.85).toFixed(gem.current_price < 0.01 ? 6 : 4)), 'BELOW', 'Stop Loss Threshold (-15%)')}
                className="px-2 py-1 bg-black border border-[#333] hover:border-red-500 text-red-400 transition-colors"
              >
                [Stop Loss: -15%]
              </button>
            </div>
          </div>

          <button
            id="btn-submit-price-alert"
            type="submit"
            className="w-full py-2 bg-[#D4AF37] hover:bg-[#c49f2f] active:scale-[0.99] text-black font-bold text-xs uppercase flex items-center justify-center space-x-1.5 border border-[#D4AF37] transition-all shadow-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ARM ACTIVE PRICE ALERT</span>
          </button>
        </form>

        {/* Configured Alerts List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[10px] text-gray-400">
            <span className="font-bold text-white uppercase">CONFIGURED THRESHOLDS FOR ${gem.ticker} ({alerts.length})</span>
            <span className="text-gray-500">SURVEILLANCE DAEMON RUNNING</span>
          </div>

          {alerts.length === 0 ? (
            <div className="p-4 text-center bg-[#121212] border border-[#222] text-gray-500">
              No active alerts set for ${gem.ticker}. Add a target threshold above.
            </div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {alerts.map((a) => {
                const isAbove = a.condition === 'ABOVE';
                const diffPct = ((a.targetPrice - gem.current_price) / gem.current_price) * 100;

                return (
                  <div 
                    key={a.id}
                    id={`alert-row-${a.id}`}
                    className={`p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                      a.triggered 
                        ? 'bg-[#00FF41]/10 border-[#00FF41] shadow-[0_0_15px_rgba(0,255,65,0.2)]'
                        : a.enabled 
                          ? 'bg-[#141414] border-[#333]' 
                          : 'bg-black/60 border-[#222] opacity-50'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleAlert(a.id)}
                        className={`w-6 h-6 flex items-center justify-center border font-bold text-[10px] ${
                          a.enabled 
                            ? isAbove ? 'bg-[#00FF41]/20 border-[#00FF41] text-[#00FF41]' : 'bg-red-500/20 border-red-500 text-red-400'
                            : 'bg-black border-gray-600 text-gray-600'
                        }`}
                        title={a.enabled ? 'Disable Alert' : 'Enable Alert'}
                      >
                        {isAbove ? '▲' : '▼'}
                      </button>

                      <div>
                        <div className="text-white font-bold flex items-center space-x-2 flex-wrap gap-y-1">
                          <span>{a.label}</span>
                          <span className="text-[10px] px-1.5 py-0.2 bg-black text-[#D4AF37] border border-[#333]">
                            {isAbove ? '≥' : '≤'} ${a.targetPrice}
                          </span>
                          <span className={`text-[10px] font-mono ${diffPct >= 0 ? 'text-[#00FF41]' : 'text-red-400'}`}>
                            ({diffPct >= 0 ? `+${diffPct.toFixed(1)}%` : `${diffPct.toFixed(1)}%`} from current)
                          </span>
                        </div>
                        
                        <div className="text-[9px] text-gray-500 mt-0.5 flex items-center space-x-2">
                          <span>Status: {
                            a.triggered 
                              ? <strong className="text-[#00FF41]">⚡ TRIGGERED @ ${a.triggeredPrice}</strong>
                              : a.enabled ? 'ACTIVE ARMED' : 'MUTED'
                          }</span>
                          <span>•</span>
                          <span>{new Date(a.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 self-end sm:self-center">
                      {a.triggered && (
                        <button
                          type="button"
                          onClick={() => handleResetTrigger(a.id)}
                          className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] text-yellow-400 border border-yellow-500/40 text-[10px] uppercase flex items-center space-x-1"
                          title="Reset Trigger State"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Rearm</span>
                        </button>
                      )}

                      <button
                        type="button"
                        id={`btn-test-trigger-${a.id}`}
                        onClick={() => handleTriggerTest(a)}
                        className="px-2 py-1 bg-black hover:bg-[#1A1A1A] text-[#00FF41] border border-[#00FF41]/40 flex items-center space-x-1 text-[10px] uppercase"
                        title="Simulate Visual Pulse Trigger"
                      >
                        <Play className="w-2.5 h-2.5 fill-[#00FF41]" />
                        <span>Test Pulse</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteAlert(a.id)}
                        className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                        title="Delete Alert"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Note */}
        <div className="text-[10px] text-gray-500 border-t border-[#222] pt-2 flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-gray-400">
            <Radio className="w-3 h-3 text-[#00FF41] animate-pulse" />
            <span>Surveillance daemon runs continuously in background. Visual pulse is dispatched on price cross.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-[#222] hover:bg-[#333] text-gray-200 text-[10px] font-bold"
          >
            CLOSE
          </button>
        </div>

      </div>
    </div>
  );
};
