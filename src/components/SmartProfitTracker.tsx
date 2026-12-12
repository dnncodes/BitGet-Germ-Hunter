import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, 
  DollarSign, 
  Percent, 
  Target, 
  ShieldCheck, 
  AlertTriangle, 
  Zap, 
  Sliders, 
  RotateCcw, 
  Save, 
  Check, 
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Calculator,
  Layers,
  Scale
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';

interface SmartProfitTrackerProps {
  gem: GoldenGerm;
  onOpenBitgetTerminal?: () => void;
}

interface SavedPosition {
  entryPrice: number;
  tokensHeld: number;
  customNotes?: string;
  updatedAt: number;
}

const STORAGE_KEY = 'gg_smart_profit_positions_v1';

export const SmartProfitTracker: React.FC<SmartProfitTrackerProps> = ({
  gem,
  onOpenBitgetTerminal
}) => {
  const currentPrice = gem.current_price > 0 ? gem.current_price : 0.001;

  // Check if position exists in localStorage
  const [entryPrice, setEntryPrice] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed[gem.id]?.entryPrice) return parsed[gem.id].entryPrice;
      }
    } catch (e) {
      console.warn('Failed to load saved position', e);
    }
    return currentPrice;
  });

  const [tokensHeld, setTokensHeld] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed[gem.id]?.tokensHeld) return parsed[gem.id].tokensHeld;
      }
    } catch (e) {
      console.warn('Failed to load saved position', e);
    }
    return 1000;
  });

  const [inputMode, setInputMode] = useState<'tokens' | 'costBasis'>('tokens');
  const [costBasisInput, setCostBasisInput] = useState<number>(() => tokensHeld * entryPrice);
  const [feeRatePct, setFeeRatePct] = useState<number>(0.1); // 0.1% trading fee
  const [isSaved, setIsSaved] = useState(false);

  // Dynamic Simulator Slider Price
  const [simulatedPriceMultiplier, setSimulatedPriceMultiplier] = useState<number>(1.0); // 1.0 = current live price
  const simulatedPrice = currentPrice * simulatedPriceMultiplier;

  // Auto-sync cost basis when tokensHeld or entryPrice changes in tokens mode
  useEffect(() => {
    if (inputMode === 'tokens') {
      setCostBasisInput(Number((tokensHeld * entryPrice).toFixed(2)));
    }
  }, [tokensHeld, entryPrice, inputMode]);

  // Save to localStorage
  const handleSavePosition = () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const data: Record<string, SavedPosition> = stored ? JSON.parse(stored) : {};
      data[gem.id] = {
        entryPrice,
        tokensHeld,
        updatedAt: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setIsSaved(true);
      haptic.playTerminalBlip('success');
      setTimeout(() => setIsSaved(false), 2500);
    } catch (e) {
      console.error('Error saving position', e);
    }
  };

  // Reset to current price
  const handleResetToMarket = () => {
    setEntryPrice(currentPrice);
    setTokensHeld(1000);
    setSimulatedPriceMultiplier(1.0);
    haptic.playTerminalBlip('click');
  };

  // Check for executed orders in Bitget history for this token
  const bitgetOrders = useMemo(() => {
    const orders = bitgetService.getOrders();
    return orders.filter(o => o.symbol.toUpperCase().includes(gem.ticker.toUpperCase()) && o.status === 'filled');
  }, [gem.ticker]);

  const handleSyncFromBitgetOrder = () => {
    if (bitgetOrders.length > 0) {
      const latestOrder = bitgetOrders[0];
      setEntryPrice(latestOrder.price || currentPrice);
      setTokensHeld(latestOrder.size);
      haptic.playTerminalBlip('success');
    }
  };

  // Calculations
  const metrics = useMemo(() => {
    const totalCost = tokensHeld * entryPrice;
    const currentMarketValue = tokensHeld * currentPrice;
    const simulatedMarketValue = tokensHeld * simulatedPrice;

    // Fees: 0.1% on buy + 0.1% on sell
    const feeCost = totalCost * (feeRatePct / 100) + currentMarketValue * (feeRatePct / 100);
    const rawPnl = currentMarketValue - totalCost;
    const netPnl = rawPnl - feeCost;
    const pnlPct = totalCost > 0 ? (rawPnl / totalCost) * 100 : 0;
    const netPnlPct = totalCost > 0 ? (netPnl / totalCost) * 100 : 0;

    // Simulated PnL
    const simRawPnl = simulatedMarketValue - totalCost;
    const simPnlPct = totalCost > 0 ? (simRawPnl / totalCost) * 100 : 0;

    // Break-even price
    const breakEvenPrice = entryPrice * (1 + (feeRatePct * 2) / 100);

    // Milestones
    const milestones = [
      {
        label: 'Stop-Loss Floor (-15%)',
        targetPrice: entryPrice * 0.85,
        targetMultiple: 0.85,
        targetRoiPct: -15,
        projectedValue: totalCost * 0.85,
        projectedPnl: -(totalCost * 0.15),
        isReached: currentPrice <= entryPrice * 0.85,
        badgeColor: 'text-red-400 border-red-400/30 bg-red-500/10'
      },
      {
        label: 'Break-Even (Net Fees)',
        targetPrice: breakEvenPrice,
        targetMultiple: 1.002,
        targetRoiPct: feeRatePct * 2,
        projectedValue: totalCost,
        projectedPnl: 0,
        isReached: currentPrice >= breakEvenPrice,
        badgeColor: 'text-gray-300 border-gray-500/30 bg-gray-500/10'
      },
      {
        label: 'TP1 (+50% Momentum)',
        targetPrice: entryPrice * 1.5,
        targetMultiple: 1.5,
        targetRoiPct: 50,
        projectedValue: totalCost * 1.5,
        projectedPnl: totalCost * 0.5,
        isReached: currentPrice >= entryPrice * 1.5,
        badgeColor: 'text-[#00FF41] border-[#00FF41]/30 bg-[#00FF41]/10'
      },
      {
        label: '2x Principal Free-Roll (+100%)',
        targetPrice: entryPrice * 2.0,
        targetMultiple: 2.0,
        targetRoiPct: 100,
        projectedValue: totalCost * 2.0,
        projectedPnl: totalCost * 1.0,
        isReached: currentPrice >= entryPrice * 2.0,
        badgeColor: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
        note: 'Sell 50% tokens to recover 100% initial capital'
      },
      {
        label: '5x Narrative Expansion (+400%)',
        targetPrice: entryPrice * 5.0,
        targetMultiple: 5.0,
        targetRoiPct: 400,
        projectedValue: totalCost * 5.0,
        projectedPnl: totalCost * 4.0,
        isReached: currentPrice >= entryPrice * 5.0,
        badgeColor: 'text-emerald-400 border-emerald-400/30 bg-emerald-500/10'
      },
      {
        label: '10x Unicorn Moonshot (+900%)',
        targetPrice: entryPrice * 10.0,
        targetMultiple: 10.0,
        targetRoiPct: 900,
        projectedValue: totalCost * 10.0,
        projectedPnl: totalCost * 9.0,
        isReached: currentPrice >= entryPrice * 10.0,
        badgeColor: 'text-purple-400 border-purple-400/30 bg-purple-500/10'
      }
    ];

    return {
      totalCost,
      currentMarketValue,
      simulatedMarketValue,
      rawPnl,
      netPnl,
      pnlPct,
      netPnlPct,
      simRawPnl,
      simPnlPct,
      breakEvenPrice,
      milestones
    };
  }, [tokensHeld, entryPrice, currentPrice, simulatedPrice, feeRatePct]);

  return (
    <div className="bg-[#121212] border border-[#2B2B2B] p-4 sm:p-5 font-mono space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222] pb-3">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-[#D4AF37]/10 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] font-bold">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                SMART PROFIT TRACKER & PNL PROJECTOR
              </span>
              <span className="px-2 py-0.5 bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-bold">
                ${gem.ticker}
              </span>
            </div>
            <div className="text-[10px] text-gray-400">
              Live cost basis tracking, fee-adjusted net returns, and milestone projections.
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2 self-end sm:self-center">
          {bitgetOrders.length > 0 && (
            <button
              type="button"
              onClick={handleSyncFromBitgetOrder}
              className="px-2 py-1 bg-[#00FF41]/10 hover:bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[10px] font-bold uppercase transition-colors"
              title="Load actual fill price & size from Bitget trade history"
            >
              Sync Bitget Order
            </button>
          )}

          <button
            type="button"
            onClick={handleSavePosition}
            className="px-2.5 py-1 bg-[#222] hover:bg-[#333] text-white border border-[#444] text-[10px] font-bold flex items-center space-x-1 transition-colors"
          >
            {isSaved ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Save className="w-3 h-3 text-gray-400" />}
            <span>{isSaved ? 'SAVED' : 'SAVE POSITION'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetToMarket}
            className="p-1 bg-[#1A1A1A] hover:bg-[#252525] text-gray-400 hover:text-white border border-[#333] transition-colors"
            title="Reset to current market price"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Position Entry & Cost Basis Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-black/60 p-3.5 border border-[#222]">
        {/* Average Entry Price */}
        <div className="sm:col-span-4 space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-gray-400 uppercase font-bold">
              Average Entry Price ($)
            </label>
            <button
              type="button"
              onClick={() => setEntryPrice(currentPrice)}
              className="text-[9px] text-[#00FF41] hover:underline"
            >
              Use Live (${currentPrice < 0.01 ? currentPrice.toFixed(6) : currentPrice.toFixed(4)})
            </button>
          </div>
          <div className="relative">
            <DollarSign className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              step="any"
              min="0.00000001"
              value={entryPrice || ''}
              onChange={(e) => setEntryPrice(Math.max(0.00000001, parseFloat(e.target.value) || 0))}
              className="w-full bg-[#181818] border border-[#333] pl-7 pr-3 py-1.5 text-xs text-white font-bold focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
        </div>

        {/* Tokens Held / Holdings */}
        <div className="sm:col-span-4 space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-gray-400 uppercase font-bold">
              Position Size (Tokens Held)
            </label>
            <span className="text-[9px] text-gray-500">${gem.ticker} Units</span>
          </div>
          <input
            type="number"
            step="any"
            min="1"
            value={tokensHeld || ''}
            onChange={(e) => setTokensHeld(Math.max(0, parseFloat(e.target.value) || 0))}
            className="w-full bg-[#181818] border border-[#333] px-3 py-1.5 text-xs text-white font-bold focus:border-[#D4AF37] focus:outline-none"
            placeholder="e.g. 5000"
          />
        </div>

        {/* Total Cost Basis Display */}
        <div className="sm:col-span-4 space-y-1">
          <label className="text-[10px] text-gray-400 uppercase font-bold">
            Total Capital Invested (Cost Basis)
          </label>
          <div className="bg-[#181818] border border-[#333] px-3 py-1.5 text-xs text-white font-bold flex items-center justify-between">
            <span>Invested:</span>
            <strong className="text-[#D4AF37]">${metrics.totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</strong>
          </div>
        </div>
      </div>

      {/* Live Unrealized PnL Dashboard Card */}
      <div className="bg-black border border-[#333] p-4 relative overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-[9px] text-gray-500 uppercase block mb-0.5">CURRENT MARKET PRICE</span>
            <div className="text-base font-bold text-white">
              ${currentPrice < 0.01 ? currentPrice.toFixed(6) : currentPrice.toFixed(4)}
            </div>
            <div className={`text-[10px] font-bold flex items-center gap-0.5 ${
              metrics.pnlPct >= 0 ? 'text-[#00FF41]' : 'text-red-400'
            }`}>
              {metrics.pnlPct >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              <span>{metrics.pnlPct >= 0 ? `+${metrics.pnlPct.toFixed(2)}%` : `${metrics.pnlPct.toFixed(2)}%`}</span>
            </div>
          </div>

          <div>
            <span className="text-[9px] text-gray-500 uppercase block mb-0.5">CURRENT POSITION VALUE</span>
            <div className="text-base font-bold text-white">
              ${metrics.currentMarketValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[9px] text-gray-400">
              Cost: ${metrics.totalCost.toFixed(2)}
            </div>
          </div>

          <div>
            <span className="text-[9px] text-gray-500 uppercase block mb-0.5">NET UNREALIZED PNL ($)</span>
            <div className={`text-base font-bold ${
              metrics.netPnl >= 0 ? 'text-[#00FF41]' : 'text-red-400'
            }`}>
              {metrics.netPnl >= 0 ? `+$${metrics.netPnl.toFixed(2)}` : `-$${Math.abs(metrics.netPnl).toFixed(2)}`}
            </div>
            <div className="text-[9px] text-gray-400">
              After 0.1% CEX/DEX fees
            </div>
          </div>

          <div>
            <span className="text-[9px] text-gray-500 uppercase block mb-0.5">NET RETURN ON CAPITAL (ROI)</span>
            <div className={`text-base font-bold ${
              metrics.netPnlPct >= 0 ? 'text-[#00FF41]' : 'text-red-400'
            }`}>
              {metrics.netPnlPct >= 0 ? `+${metrics.netPnlPct.toFixed(2)}%` : `${metrics.netPnlPct.toFixed(2)}%`}
            </div>
            <div className="text-[9px] text-gray-400">
              Break-Even: ${metrics.breakEvenPrice < 0.01 ? metrics.breakEvenPrice.toFixed(6) : metrics.breakEvenPrice.toFixed(4)}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive 'What-If' Price Target Simulator Slider */}
      <div className="bg-[#151515] p-3.5 border border-[#2A2A2A] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Interactive PnL Scenario Simulator</span>
          </div>
          <div className="text-xs font-mono">
            <span className="text-gray-400">Simulated Price: </span>
            <strong className="text-[#00FF41]">
              ${simulatedPrice < 0.01 ? simulatedPrice.toFixed(6) : simulatedPrice.toFixed(4)}
            </strong>{' '}
            <span className="text-[10px] text-[#D4AF37]">({simulatedPriceMultiplier.toFixed(2)}x / {metrics.simPnlPct >= 0 ? `+${metrics.simPnlPct.toFixed(1)}%` : `${metrics.simPnlPct.toFixed(1)}%`})</span>
          </div>
        </div>

        <input
          type="range"
          min="0.2"
          max="10.0"
          step="0.1"
          value={simulatedPriceMultiplier}
          onChange={(e) => setSimulatedPriceMultiplier(parseFloat(e.target.value))}
          className="w-full accent-[#D4AF37] cursor-pointer"
        />

        {/* Quick Multiplier Buttons */}
        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
          <span className="text-[9px] text-gray-500 uppercase">QUICK TARGETS:</span>
          {[
            { m: 0.85, label: 'SL (-15%)' },
            { m: 1.0, label: 'Current' },
            { m: 1.5, label: '+50%' },
            { m: 2.0, label: '2x' },
            { m: 3.0, label: '3x' },
            { m: 5.0, label: '5x' },
            { m: 10.0, label: '10x' }
          ].map((item) => (
            <button
              key={item.m}
              type="button"
              onClick={() => {
                setSimulatedPriceMultiplier(item.m);
                haptic.playTerminalBlip('click');
              }}
              className={`px-2 py-0.5 text-[10px] font-bold border transition-colors ${
                Math.abs(simulatedPriceMultiplier - item.m) < 0.05
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-black text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Simulated Outcome Highlight */}
        <div className="bg-black p-2.5 border border-[#222] flex items-center justify-between text-xs">
          <span className="text-gray-400">Simulated Total Position Value:</span>
          <div className="text-right">
            <span className="text-white font-bold">${metrics.simulatedMarketValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            <span className={`ml-2 font-bold ${metrics.simRawPnl >= 0 ? 'text-[#00FF41]' : 'text-red-400'}`}>
              ({metrics.simRawPnl >= 0 ? `+$${metrics.simRawPnl.toFixed(2)}` : `-$${Math.abs(metrics.simRawPnl).toFixed(2)}`})
            </span>
          </div>
        </div>
      </div>

      {/* Target Profit Milestones Table */}
      <div className="bg-black/60 p-3.5 border border-[#222] space-y-2.5">
        <div className="flex items-center justify-between border-b border-[#222] pb-2">
          <div className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Target Profit Milestones & Exit Strategy</span>
          </div>
          <span className="text-[9px] text-gray-500">
            Based on Entry: ${entryPrice < 0.01 ? entryPrice.toFixed(6) : entryPrice.toFixed(4)}
          </span>
        </div>

        <div className="space-y-1.5">
          {metrics.milestones.map((m, idx) => (
            <div 
              key={idx}
              className={`p-2 border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs ${
                m.isReached ? 'bg-[#181818] border-[#00FF41]/60' : 'bg-[#131313] border-[#222]'
              }`}
            >
              <div className="flex items-center space-x-2">
                <span className={`px-1.5 py-0.2 text-[9px] font-bold border ${m.badgeColor}`}>
                  {m.targetMultiple}x
                </span>
                <div>
                  <span className="text-white font-bold">{m.label}</span>
                  {m.note && <span className="text-[10px] text-amber-400 ml-1.5">({m.note})</span>}
                </div>
              </div>

              <div className="flex items-center space-x-4 self-end sm:self-center text-[11px]">
                <div className="text-gray-400">
                  Target: <strong className="text-white">${m.targetPrice < 0.01 ? m.targetPrice.toFixed(6) : m.targetPrice.toFixed(4)}</strong>
                </div>
                <div className="text-right">
                  <span className="text-gray-400">Payout: </span>
                  <strong className="text-white">${m.projectedValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>{' '}
                  <span className={m.projectedPnl >= 0 ? 'text-[#00FF41]' : 'text-red-400'}>
                    ({m.projectedPnl >= 0 ? `+$${m.projectedPnl.toFixed(0)}` : `-$${Math.abs(m.projectedPnl).toFixed(0)}`})
                  </span>
                </div>
                {m.isReached ? (
                  <span className="px-1.5 py-0.2 bg-[#00FF41] text-black text-[9px] font-bold">
                    REACHED ✅
                  </span>
                ) : (
                  <span className="text-gray-500 text-[9px]">PENDING</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
