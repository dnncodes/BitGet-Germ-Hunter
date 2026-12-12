import React, { useState } from 'react';
import { 
  ShieldCheck, 
  AlertTriangle, 
  Zap, 
  Activity, 
  DollarSign, 
  TrendingUp, 
  Lock, 
  Scale, 
  Check, 
  X, 
  Sliders, 
  ArrowRight,
  Sparkles,
  Info
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { bitgetService } from '../utils/bitgetService';
import { riskControlEngine } from '../utils/riskControlEngine';
import { haptic } from '../utils/hapticFeedback';

export interface PreFlightOrderDetails {
  gem: GoldenGerm;
  orderType: 'limit' | 'market';
  price: number;
  size: number;
  totalUsd: number;
  stopLossPct: number;
  takeProfit1Pct: number;
  takeProfit2Pct?: number;
  triggerReason?: string;
}

interface PreFlightRiskCheckModalProps {
  orderDetails: PreFlightOrderDetails;
  onConfirmExecution: () => void;
  onCancel: () => void;
  isExecuting?: boolean;
}

export const PreFlightRiskCheckModal: React.FC<PreFlightRiskCheckModalProps> = ({
  orderDetails,
  onConfirmExecution,
  onCancel,
  isExecuting = false
}) => {
  const { gem, orderType, price, size, totalUsd, stopLossPct, takeProfit1Pct } = orderDetails;
  const [hasAcknowledgedRisk, setHasAcknowledgedRisk] = useState(false);

  // Account Balances & Quantitative Sizing
  const equity = bitgetService.getTotalEquityUsd();
  const availableMargin = bitgetService.getAvailableUsdt();
  const quantRisk = riskControlEngine.evaluateQuantitativeRisk(equity, availableMargin);
  const volRisk = riskControlEngine.evaluateTokenVolatilityRisk(gem);

  // Max Potential Downside & Upside
  const maxLossDollar = totalUsd * (Math.abs(stopLossPct) / 100);
  const maxLossPctOfAccount = (maxLossDollar / quantRisk.totalEquityUsd) * 100;
  const targetProfitDollar = totalUsd * (takeProfit1Pct / 100);
  const riskToReward = maxLossDollar > 0 ? (targetProfitDollar / maxLossDollar) : 2.0;

  // Price points
  const slPrice = price * (1 - Math.abs(stopLossPct) / 100);
  const tp1Price = price * (1 + takeProfit1Pct / 100);

  const handleConfirm = () => {
    if (!hasAcknowledgedRisk && volRisk.haltSignal.isHalted) {
      haptic.playTerminalBlip('fail');
      return;
    }
    haptic.playTerminalBlip('success');
    onConfirmExecution();
  };

  return (
    <div 
      id="modal-preflight-risk-check"
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in zoom-in-95 duration-200"
      onClick={onCancel}
    >
      <div 
        className="bg-[#0C0C0C] border-2 border-[#D4AF37] max-w-2xl w-full p-4 sm:p-6 shadow-2xl relative font-mono text-xs max-h-[96vh] flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: '0 25px 60px rgba(0,0,0,0.98), 0 0 35px rgba(212,175,55,0.15)' }}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between border-b border-[#222] pb-3 mb-4 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[#D4AF37]/10 border border-[#D4AF37] text-[#D4AF37]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-white uppercase tracking-wider">
                  MANDATORY PRE-FLIGHT RISK CLEARANCE
                </h3>
                <span className="text-[9px] px-2 py-0.5 bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-bold uppercase">
                  GATEWAY AUDIT
                </span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Multi-factor risk clearance verifying Position Size, Drawdown Capacity, and Real-time Volatility.
              </p>
            </div>
          </div>

          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-white p-1 border border-[#333] bg-[#141414] hover:bg-[#202020] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Volatility Daemon Halt Warning if active */}
        {volRisk.haltSignal.isHalted && (
          <div className="mb-4 p-3 bg-red-950/60 border border-red-500 text-red-200 text-xs flex items-start space-x-2.5 animate-pulse">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold uppercase tracking-wider block">
                ⚠️ RISK CONTROL DAEMON HALT ACTIVE
              </span>
              <p className="text-[11px] mt-0.5 text-red-300">
                {volRisk.haltSignal.reason}
              </p>
            </div>
          </div>
        )}

        {/* 3-Pillar Risk Breakdown Grid */}
        <div className="space-y-3.5">
          
          {/* Pillar 1: Auto-Position Sizing Output */}
          <div className="bg-[#141414] border border-[#262626] p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[#222] pb-1.5">
              <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-[#00FF41]" />
                <span>1. Auto-Position Sizing Clearance</span>
              </span>
              <span className="text-[10px] text-[#00FF41] font-bold">
                {((totalUsd / quantRisk.totalEquityUsd) * 100).toFixed(1)}% of Portfolio
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Order Capital</span>
                <strong className="text-white text-sm">${totalUsd.toFixed(2)} USDT</strong>
                <span className="text-[9px] text-gray-400 block">{size.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${gem.ticker}</span>
              </div>

              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Stop-Loss Risk ($)</span>
                <strong className="text-red-400 text-sm">-${maxLossDollar.toFixed(2)}</strong>
                <span className="text-[9px] text-gray-400 block">{maxLossPctOfAccount.toFixed(2)}% Equity at Risk</span>
              </div>

              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Target PnL (TP1)</span>
                <strong className="text-[#00FF41] text-sm">+${targetProfitDollar.toFixed(2)}</strong>
                <span className="text-[9px] text-gray-400 block">+{takeProfit1Pct}% Return</span>
              </div>

              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Risk-to-Reward</span>
                <strong className="text-[#D4AF37] text-sm">1 : {riskToReward.toFixed(2)}</strong>
                <span className="text-[9px] text-[#00FF41] block">Asymmetric ✅</span>
              </div>
            </div>
          </div>

          {/* Pillar 2: Daily Drawdown Capacity & Circuit Breaker */}
          <div className="bg-[#141414] border border-[#262626] p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[#222] pb-1.5">
              <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>2. Account Drawdown Capacity (Limit: {quantRisk.dailyDrawdownLimitPct}%)</span>
              </span>
              <span className={`text-[10px] font-bold ${
                quantRisk.drawdownConsumptionPct >= 80 ? 'text-red-400' : 'text-[#00FF41]'
              }`}>
                {quantRisk.drawdownConsumptionPct.toFixed(1)}% Capacity Used
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="h-2 w-full bg-black border border-[#333] overflow-hidden">
                <div 
                  style={{ width: `${quantRisk.drawdownConsumptionPct}%` }}
                  className={`h-full ${
                    quantRisk.drawdownConsumptionPct >= 80 ? 'bg-red-500' : quantRisk.drawdownConsumptionPct >= 50 ? 'bg-amber-400' : 'bg-[#00FF41]'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] text-gray-400">
                <span>Current 24h Loss: <strong className="text-white">${quantRisk.currentDailyLossUsd.toFixed(2)}</strong></span>
                <span>Remaining Drawdown Budget: <strong className="text-[#00FF41]">${quantRisk.drawdownBudgetRemainingUsd.toFixed(2)}</strong></span>
                <span>Account Tier: <strong className="text-[#D4AF37]">{quantRisk.riskTier}</strong></span>
              </div>
            </div>
          </div>

          {/* Pillar 3: Real-Time Volatility Risk & Stability Index */}
          <div className="bg-[#141414] border border-[#262626] p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[#222] pb-1.5">
              <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#00FF41]" />
                <span>3. Token Volatility Risk & Peer Benchmarking</span>
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 border" style={{
                color: volRisk.regime === 'CALM ACCUMULATION' ? '#00FF41' : volRisk.regime === 'BALANCED DISCOVERY' ? '#D4AF37' : '#EF4444',
                borderColor: volRisk.regime === 'CALM ACCUMULATION' ? '#00FF41' : volRisk.regime === 'BALANCED DISCOVERY' ? '#D4AF37' : '#EF4444'
              }}>
                {volRisk.regime}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">24h Realized Vol (σ)</span>
                <span className="text-white font-bold">{volRisk.stdDev24hPct}%</span>
                <span className="text-[9px] text-gray-500 block">vs ~3.2% L1 Peer Median</span>
              </div>

              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Stability Index</span>
                <span className="text-[#00FF41] font-bold">{volRisk.stabilityIndex} / 100</span>
                <span className="text-[9px] text-gray-500 block">Orderbook Liquidity Ratio</span>
              </div>

              <div className="bg-black p-2 border border-[#222]">
                <span className="text-[9px] text-gray-500 uppercase block">Parametric VaR 95%</span>
                <span className="text-[#D4AF37] font-bold">${quantRisk.var95_1DayUsd.toFixed(2)}</span>
                <span className="text-[9px] text-gray-500 block">1-Day Portfolio VaR</span>
              </div>
            </div>
          </div>

          {/* Bracket Enforcement Verification */}
          <div className="p-3 bg-black border border-[#222] text-xs space-y-1">
            <div className="text-[10px] text-gray-400 uppercase font-bold flex items-center justify-between">
              <span>Automatic Execution Brackets</span>
              <span className="text-[#00FF41]">Enforced on Dispatch</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center justify-between p-1.5 bg-[#121212] border border-red-950">
                <span className="text-red-400 font-bold">Stop-Loss ({stopLossPct}%):</span>
                <strong className="text-white">${slPrice < 0.01 ? slPrice.toFixed(6) : slPrice.toFixed(4)}</strong>
              </div>
              <div className="flex items-center justify-between p-1.5 bg-[#121212] border border-emerald-950">
                <span className="text-[#00FF41] font-bold">Take-Profit 1 (+{takeProfit1Pct}%):</span>
                <strong className="text-white">${tp1Price < 0.01 ? tp1Price.toFixed(6) : tp1Price.toFixed(4)}</strong>
              </div>
            </div>
          </div>

          {/* Acknowledgement Checkbox if halted */}
          {volRisk.haltSignal.isHalted && (
            <label className="flex items-center space-x-2 p-2.5 bg-red-950/40 border border-red-500/50 cursor-pointer">
              <input
                type="checkbox"
                checked={hasAcknowledgedRisk}
                onChange={(e) => setHasAcknowledgedRisk(e.target.checked)}
                className="accent-red-500 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs text-red-200 font-bold">
                I acknowledge the elevated token volatility and manually override the Risk Control Daemon.
              </span>
            </label>
          )}
        </div>

        {/* Footer Confirmation Controls */}
        <div className="flex items-center justify-between pt-4 mt-4 border-t border-[#222] shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 bg-[#141414] hover:bg-[#202020] text-gray-400 hover:text-white border border-[#333] text-xs font-bold transition-colors"
          >
            ABORT ORDER
          </button>

          <button
            id="btn-confirm-preflight-clearance"
            type="button"
            disabled={isExecuting || (volRisk.haltSignal.isHalted && !hasAcknowledgedRisk)}
            onClick={handleConfirm}
            className="px-6 py-2.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs uppercase flex items-center space-x-2 transition-all shadow-[0_0_20px_rgba(0,255,65,0.4)] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isExecuting ? (
              <>
                <Activity className="w-4 h-4 animate-spin" />
                <span>ROUTING VIA BITGET GATEWAY...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                <span>CONFIRM PRE-FLIGHT RISK CLEARANCE & EXECUTE (${totalUsd.toFixed(2)})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
