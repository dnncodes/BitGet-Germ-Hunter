import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, AlertTriangle, Activity, RefreshCw } from 'lucide-react';
import { bitgetService } from '../utils/bitgetService';
import { riskControlEngine, QuantitativeRiskMetrics } from '../utils/riskControlEngine';

interface DrawdownMonitorProps {
  onOpenBitgetTerminal?: () => void;
}

export const DrawdownMonitor: React.FC<DrawdownMonitorProps> = ({ onOpenBitgetTerminal }) => {
  const [showPopover, setShowPopover] = useState(false);
  const [equity, setEquity] = useState<number>(bitgetService.getTotalEquityUsd());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [dailyLoss, setDailyLoss] = useState<number>(0);

  // Subscribe to Bitget Service updates
  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setEquity(bitgetService.getTotalEquityUsd());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
      const pnl = bitgetService.getDailyRealizedPnl();
      if (pnl.pnlUsd < 0) {
        setDailyLoss(Math.abs(pnl.pnlUsd));
      } else {
        setDailyLoss(0);
      }
    });

    // Initial check
    const pnl = bitgetService.getDailyRealizedPnl();
    if (pnl.pnlUsd < 0) setDailyLoss(Math.abs(pnl.pnlUsd));

    return unsub;
  }, []);

  const quantRisk: QuantitativeRiskMetrics = riskControlEngine.evaluateQuantitativeRisk(
    equity,
    availableUsdt,
    dailyLoss
  );

  // Visual status & border color dynamic calculation
  const consumption = quantRisk.drawdownConsumptionPct;
  let statusColor = 'border-[#00FF41]/40 bg-[#00FF41]/5 text-[#00FF41]';
  let badgeLabel = 'SAFE';
  let pulseClass = '';

  if (quantRisk.isCircuitBreakerTripped) {
    statusColor = 'border-red-500 bg-red-950/80 text-red-400';
    badgeLabel = 'BREACHED / HALTED';
    pulseClass = 'animate-pulse';
  } else if (consumption >= 80) {
    statusColor = 'border-red-500/80 bg-red-950/40 text-red-400';
    badgeLabel = 'RISK CRITICAL';
    pulseClass = 'animate-pulse';
  } else if (consumption >= 50) {
    statusColor = 'border-amber-400/80 bg-amber-950/30 text-amber-300';
    badgeLabel = 'ELEVATED';
  }

  return (
    <div className="relative font-mono">
      <button
        id="btn-header-drawdown-monitor"
        type="button"
        onClick={() => setShowPopover(!showPopover)}
        className={`flex items-center space-x-1.5 px-2.5 py-1 border transition-all text-[10px] ${statusColor} ${pulseClass} hover:brightness-125 cursor-pointer`}
        title="Click to view quantitative drawdown risk analytics and circuit breaker status"
      >
        {quantRisk.isCircuitBreakerTripped ? (
          <Lock className="w-3 h-3 text-red-400 animate-bounce" />
        ) : consumption >= 80 ? (
          <AlertTriangle className="w-3 h-3 text-red-400" />
        ) : (
          <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
        )}
        <span className="text-gray-400">DRAWDOWN:</span>
        <span className="font-bold">
          {quantRisk.currentDailyLossPct.toFixed(1)}% / {quantRisk.dailyDrawdownLimitPct}%
        </span>
        <span className="px-1 py-0.2 bg-black/40 border border-current text-[8px] font-bold">
          {badgeLabel}
        </span>
      </button>

      {/* Popover Dropdown Card */}
      {showPopover && (
        <>
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setShowPopover(false)} 
          />
          <div className="absolute right-0 mt-2 w-80 bg-[#0E0E0E] border-2 border-[#333] shadow-2xl p-3.5 z-50 text-xs space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-[#222] pb-2">
              <div className="flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-bold text-white uppercase">Drawdown Risk Monitor</span>
              </div>
              <span className="text-[9px] text-[#D4AF37] px-1.5 py-0.5 bg-[#D4AF37]/10 border border-[#D4AF37]/30">
                {quantRisk.riskTier}
              </span>
            </div>

            {/* Consumption Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-gray-400">Daily Loss Capacity:</span>
                <strong className={consumption >= 80 ? 'text-red-400' : 'text-[#00FF41]'}>
                  {consumption.toFixed(1)}% Consumed
                </strong>
              </div>
              <div className="h-2 w-full bg-black border border-[#333] overflow-hidden">
                <div 
                  style={{ width: `${Math.min(100, consumption)}%` }}
                  className={`h-full transition-all ${
                    consumption >= 80 ? 'bg-red-500' : consumption >= 50 ? 'bg-amber-400' : 'bg-[#00FF41]'
                  }`}
                />
              </div>
            </div>

            {/* Quantitative Risk Breakdown */}
            <div className="grid grid-cols-2 gap-2 text-[11px] bg-black p-2.5 border border-[#222]">
              <div>
                <span className="text-[9px] text-gray-500 uppercase block">Account Equity</span>
                <span className="font-bold text-white">${quantRisk.totalEquityUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 uppercase block">Max Daily Loss Cap</span>
                <span className="font-bold text-red-400">${(quantRisk.totalEquityUsd * (quantRisk.dailyDrawdownLimitPct / 100)).toFixed(2)}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 uppercase block">Parametric VaR (95%)</span>
                <span className="font-bold text-[#D4AF37]">${quantRisk.var95_1DayUsd.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 uppercase block">Single Order Cap</span>
                <span className="font-bold text-[#00FF41]">${quantRisk.maxSingleOrderCapUsd.toFixed(2)}</span>
              </div>
            </div>

            {/* Circuit Breaker Status Banner */}
            <div className={`p-2 border text-[10px] ${
              quantRisk.isCircuitBreakerTripped 
                ? 'bg-red-950/60 border-red-500 text-red-200' 
                : 'bg-[#141414] border-[#262626] text-gray-400'
            }`}>
              <div className="flex items-center space-x-1.5 font-bold">
                <Lock className="w-3 h-3 text-[#00FF41]" />
                <span className="text-white">Circuit Breaker: {quantRisk.isCircuitBreakerTripped ? 'TRIPPED (HALT)' : 'ARMED'}</span>
              </div>
              <p className="mt-0.5 text-[9px]">
                {quantRisk.isCircuitBreakerTripped 
                  ? 'All automated entries locked out until daily 00:00 UTC rollover.'
                  : `Automated trading will automatically freeze if 24h loss hits ${quantRisk.dailyDrawdownLimitPct}%.`}
              </p>
            </div>

            {onOpenBitgetTerminal && (
              <button
                type="button"
                onClick={() => {
                  setShowPopover(false);
                  onOpenBitgetTerminal();
                }}
                className="w-full py-1.5 bg-[#1C1C1C] hover:bg-[#282828] text-[#D4AF37] border border-[#D4AF37]/40 text-center text-[10px] font-bold uppercase transition-colors"
              >
                Configure Rules in Bitget Terminal →
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
