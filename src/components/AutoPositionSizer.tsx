import React, { useState, useMemo } from 'react';
import { 
  Calculator, 
  DollarSign, 
  Percent, 
  ShieldCheck, 
  AlertTriangle, 
  Zap, 
  TrendingUp, 
  ArrowRight, 
  RefreshCw, 
  Sliders, 
  Check, 
  HelpCircle,
  Layers,
  Scale
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';

interface AutoPositionSizerProps {
  gems?: GoldenGerm[];
  initialGem?: GoldenGerm;
  onApplyToSnipe?: (gem: GoldenGerm, customUsd: number, stopLossPct: number, takeProfitPct: number) => void;
}

export const AutoPositionSizer: React.FC<AutoPositionSizerProps> = ({
  gems = [],
  initialGem,
  onApplyToSnipe
}) => {
  // Available live scanned gems (zero static seed fallback)
  const gemsList: GoldenGerm[] = gems.length > 0 ? gems : initialGem ? [initialGem] : [];
  const [selectedGemId, setSelectedGemId] = useState<string>(
    initialGem ? initialGem.id : (gemsList[0]?.id || '')
  );

  const selectedGem = useMemo(() => {
    return gemsList.find(g => g.id === selectedGemId) || gemsList[0] || initialGem;
  }, [gemsList, selectedGemId, initialGem]);

  // Account Balance Sizing Source
  const availableUsdt = bitgetService.getAvailableUsdt();
  const totalEquity = bitgetService.getTotalEquityUsd();
  const [useCustomEquity, setUseCustomEquity] = useState(false);
  const [customEquityInput, setCustomEquityInput] = useState<number>(10000);

  const effectiveAccountEquity = useCustomEquity 
    ? Math.max(10, customEquityInput) 
    : Math.max(10, totalEquity > 0 ? totalEquity : 10000);

  // Risk Parameters
  const [riskPctPerTrade, setRiskPctPerTrade] = useState<number>(1.5); // % of account risked on Stop Loss
  const [stopLossPct, setStopLossPct] = useState<number>(15); // e.g. 15% drop from entry
  const [customStopLossPrice, setCustomStopLossPrice] = useState<string>('');
  const [usePriceForSL, setUsePriceForSL] = useState(false);

  const [takeProfitMultiplier, setTakeProfitMultiplier] = useState<number>(3.0); // 3x / +200% or R:R target
  const [maxAllocationCapPct, setMaxAllocationCapPct] = useState<number>(25); // Max % of portfolio allowed in one position
  const [winRateEstPct, setWinRateEstPct] = useState<number>(60); // Win rate estimate for Kelly

  // Token Price
  const currentTokenPrice = selectedGem ? (selectedGem.current_price > 0 ? selectedGem.current_price : 0.001) : 1;

  // Effective Stop Loss %
  const effectiveStopLossPct = useMemo(() => {
    if (usePriceForSL && customStopLossPrice) {
      const slPrice = parseFloat(customStopLossPrice);
      if (slPrice > 0 && slPrice < currentTokenPrice) {
        return Math.max(1, ((currentTokenPrice - slPrice) / currentTokenPrice) * 100);
      }
    }
    return Math.max(1, stopLossPct);
  }, [usePriceForSL, customStopLossPrice, currentTokenPrice, stopLossPct]);

  // Calculations
  const calculations = useMemo(() => {
    // 1. Max dollar at risk = Equity * (Risk % / 100)
    const maxRiskDollar = effectiveAccountEquity * (riskPctPerTrade / 100);

    // 2. Base position size = Max Risk Dollar / (Stop Loss % / 100)
    const slDecimal = effectiveStopLossPct / 100;
    let optimalPositionDollar = slDecimal > 0 ? (maxRiskDollar / slDecimal) : 0;

    // 3. Asymmetric Score Modifier: If score >= 90, slight booster (1.15x), if < 70, conservative (0.8x)
    // No score => no evidence-based adjustment. Policy (audit C-3): size conservatively (0.5x),
    // never assume a neutral or strong score.
    const auditScore = selectedGem?.audit?.asymmetric_score;
    let scoreMultiplier = 0.5;
    if (typeof auditScore === 'number' && Number.isFinite(auditScore)) {
      if (auditScore >= 90) scoreMultiplier = 1.15;
      else if (auditScore >= 80) scoreMultiplier = 1.0;
      else scoreMultiplier = 0.85;
    }

    const scoreAdjustedDollar = optimalPositionDollar * scoreMultiplier;

    // 4. Hard Cap: Cannot exceed Max Portfolio Allocation Cap
    const maxAllowedDollar = effectiveAccountEquity * (maxAllocationCapPct / 100);
    const finalPositionDollar = Math.min(scoreAdjustedDollar, maxAllowedDollar);
    const isCapped = scoreAdjustedDollar > maxAllowedDollar;

    // 5. Quantity of tokens
    const tokenQuantity = currentTokenPrice > 0 ? (finalPositionDollar / currentTokenPrice) : 0;

    // 6. Actual Stop Loss Dollar Loss
    const actualLossOnSL = finalPositionDollar * (effectiveStopLossPct / 100);

    // 7. Stop Loss and Take Profit Price targets
    const slPrice = currentTokenPrice * (1 - effectiveStopLossPct / 100);
    const tpPrice = currentTokenPrice * takeProfitMultiplier;
    const tpGainPct = (takeProfitMultiplier - 1) * 100;
    const expectedProfitDollar = finalPositionDollar * (takeProfitMultiplier - 1);

    // 8. Risk-to-Reward Ratio (R:R)
    const riskToRewardRatio = actualLossOnSL > 0 ? (expectedProfitDollar / actualLossOnSL) : 0;

    // 9. Kelly Criterion Sizing = W - ((1 - W) / R)
    const p = winRateEstPct / 100;
    const q = 1 - p;
    const b = Math.max(0.1, riskToRewardRatio);
    const kellyFraction = Math.max(0, (p * b - q) / b);
    const halfKellyPct = (kellyFraction * 100) / 2;

    return {
      maxRiskDollar,
      optimalPositionDollar,
      scoreAdjustedDollar,
      finalPositionDollar,
      isCapped,
      maxAllowedDollar,
      tokenQuantity,
      actualLossOnSL,
      slPrice,
      tpPrice,
      tpGainPct,
      expectedProfitDollar,
      riskToRewardRatio,
      kellyFraction,
      halfKellyPct,
      scoreMultiplier,
      positionPctOfEquity: (finalPositionDollar / effectiveAccountEquity) * 100
    };
  }, [
    effectiveAccountEquity,
    riskPctPerTrade,
    effectiveStopLossPct,
    selectedGem,
    maxAllocationCapPct,
    currentTokenPrice,
    takeProfitMultiplier,
    winRateEstPct
  ]);

  const handleApplyToSniper = () => {
    haptic.playTerminalBlip('success');
    if (selectedGem && onApplyToSnipe) {
      onApplyToSnipe(
        selectedGem,
        calculations.finalPositionDollar,
        -effectiveStopLossPct,
        calculations.tpGainPct
      );
    }
  };

  return (
    <div className="bg-[#111] border border-[#2A2A2A] p-4 sm:p-5 font-mono space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222] pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 bg-[#00FF41]/10 border border-[#00FF41]/40 flex items-center justify-center text-[#00FF41]">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                AUTO-POSITION SIZER & RISK ENGINE
              </h2>
              <span className="px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 text-[10px] font-bold">
                FIXED-FRACTIONAL & KELLY
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Calculates mathematically optimal capital allocation based on exact downside risk tolerance and stop-loss distance.
            </p>
          </div>
        </div>

        {/* Live / Simulated Equity Badge */}
        <div className="flex items-center space-x-2 bg-black px-3 py-1.5 border border-[#333]">
          <div className="text-right text-[11px]">
            <div className="text-gray-500 uppercase text-[9px]">ACTIVE SIZING EQUITY</div>
            <div className="text-[#00FF41] font-bold">
              ${effectiveAccountEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUseCustomEquity(!useCustomEquity)}
            className="px-2 py-1 bg-[#1E1E1E] text-gray-300 hover:text-white border border-[#444] text-[10px] transition-colors"
          >
            {useCustomEquity ? 'Use Bitget Balance' : 'Custom Equity'}
          </button>
        </div>
      </div>

      {/* Target Token & Account Equity Control Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-black/60 p-3.5 border border-[#222]">
        {/* Token Selector */}
        <div className="md:col-span-5 space-y-1">
          <label className="block text-[10px] text-gray-400 uppercase font-bold">
            Target Golden Germ Token
          </label>
          <select
            value={selectedGemId}
            onChange={(e) => {
              setSelectedGemId(e.target.value);
              haptic.playTerminalBlip('click');
            }}
            className="w-full bg-[#181818] border border-[#333] text-white px-3 py-2 text-xs font-mono focus:border-[#00FF41] focus:outline-none"
          >
            {gemsList.map((gem) => (
              <option key={gem.id} value={gem.id}>
                ${gem.ticker} ({gem.token_name}) — Score: {gem.audit.asymmetric_score}/100 | ${gem.current_price}
              </option>
            ))}
          </select>
        </div>

        {/* Custom Equity Input if toggled */}
        {useCustomEquity ? (
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[10px] text-gray-400 uppercase font-bold">
              Hypothetical Portfolio Equity ($)
            </label>
            <div className="relative">
              <DollarSign className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min="50"
                step="500"
                value={customEquityInput}
                onChange={(e) => setCustomEquityInput(Math.max(10, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#181818] border border-[#333] pl-7 pr-3 py-2 text-xs text-white font-bold focus:border-[#00FF41] focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[10px] text-gray-400 uppercase font-bold">
              Bitget Live Available Margin
            </label>
            <div className="bg-[#181818] border border-[#333] px-3 py-2 text-xs text-white flex items-center justify-between">
              <span className="text-gray-400">Available USDT:</span>
              <strong className="text-[#00FF41]">${availableUsdt.toFixed(2)}</strong>
            </div>
          </div>
        )}

        {/* Live Token Price & Asymmetric Score Badge */}
        <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3 bg-[#161616] p-2 border border-[#292929]">
          <div>
            <div className="text-[9px] text-gray-500 uppercase">Live Token Price</div>
            <div className="text-xs font-bold text-white">
              ${currentTokenPrice < 0.01 ? currentTokenPrice.toFixed(6) : currentTokenPrice.toFixed(4)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9px] text-gray-500 uppercase">Asym Score</div>
            <div className="text-xs font-bold text-[#D4AF37]">
              {selectedGem?.audit.asymmetric_score ?? 'N/A'}{typeof selectedGem?.audit.asymmetric_score === 'number' ? '/100' : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Risk Parameters Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Step 1: Defined Max Account Risk % */}
        <div className="bg-[#151515] border border-[#292929] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5 uppercase">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>1. Max Account Risk</span>
            </span>
            <span className="text-xs font-bold text-[#00FF41] bg-black px-2 py-0.5 border border-[#00FF41]/30">
              {riskPctPerTrade}% = ${calculations.maxRiskDollar.toFixed(2)}
            </span>
          </div>

          <p className="text-[10px] text-gray-400">
            Absolute maximum loss tolerated if Stop Loss is breached.
          </p>

          <input
            type="range"
            min="0.25"
            max="5"
            step="0.25"
            value={riskPctPerTrade}
            onChange={(e) => {
              setRiskPctPerTrade(parseFloat(e.target.value));
              haptic.playTerminalBlip('click');
            }}
            className="w-full accent-[#00FF41] cursor-pointer"
          />

          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
            {[0.5, 1.0, 1.5, 2.0, 3.0, 5.0].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => {
                  setRiskPctPerTrade(pct);
                  haptic.playTerminalBlip('click');
                }}
                className={`px-2 py-1 text-[10px] font-bold border transition-colors ${
                  riskPctPerTrade === pct
                    ? 'bg-[#00FF41] text-black border-[#00FF41]'
                    : 'bg-black text-gray-400 border-[#333] hover:text-white'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Stop Loss Distance */}
        <div className="bg-[#151515] border border-[#292929] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5 uppercase">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>2. Stop Loss Distance</span>
            </span>
            <span className="text-xs font-bold text-amber-400 bg-black px-2 py-0.5 border border-amber-400/30">
              -{effectiveStopLossPct.toFixed(1)}% (${calculations.slPrice < 0.01 ? calculations.slPrice.toFixed(6) : calculations.slPrice.toFixed(4)})
            </span>
          </div>

          <p className="text-[10px] text-gray-400">
            Technical invalidation zone below key structure / liquidity floor.
          </p>

          <input
            type="range"
            min="5"
            max="40"
            step="1"
            value={stopLossPct}
            onChange={(e) => {
              setStopLossPct(parseFloat(e.target.value));
              setUsePriceForSL(false);
              haptic.playTerminalBlip('click');
            }}
            className="w-full accent-amber-400 cursor-pointer"
          />

          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
            {[8, 10, 15, 20, 25, 30].map((sl) => (
              <button
                key={sl}
                type="button"
                onClick={() => {
                  setStopLossPct(sl);
                  setUsePriceForSL(false);
                  haptic.playTerminalBlip('click');
                }}
                className={`px-2 py-1 text-[10px] font-bold border transition-colors ${
                  !usePriceForSL && stopLossPct === sl
                    ? 'bg-amber-400 text-black border-amber-400'
                    : 'bg-black text-gray-400 border-[#333] hover:text-white'
                }`}
              >
                -{sl}%
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Take-Profit Target Multiplier */}
        <div className="bg-[#151515] border border-[#292929] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5 uppercase">
              <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>3. Target Multiple & R:R</span>
            </span>
            <span className="text-xs font-bold text-[#D4AF37] bg-black px-2 py-0.5 border border-[#D4AF37]/30">
              {takeProfitMultiplier}x (${calculations.tpPrice < 0.01 ? calculations.tpPrice.toFixed(6) : calculations.tpPrice.toFixed(4)})
            </span>
          </div>

          <p className="text-[10px] text-gray-400">
            Asymmetric reward target. Implied R:R is <strong>{calculations.riskToRewardRatio.toFixed(1)}:1</strong>.
          </p>

          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
            {[
              { mult: 1.5, label: '1.5x (+50%)' },
              { mult: 2.0, label: '2.0x (2x)' },
              { mult: 3.0, label: '3.0x (3x)' },
              { mult: 5.0, label: '5.0x (5x)' },
              { mult: 10.0, label: '10x (Moon)' }
            ].map((tp) => (
              <button
                key={tp.mult}
                type="button"
                onClick={() => {
                  setTakeProfitMultiplier(tp.mult);
                  haptic.playTerminalBlip('click');
                }}
                className={`px-2 py-1 text-[10px] font-bold border transition-colors ${
                  takeProfitMultiplier === tp.mult
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-black text-gray-400 border-[#333] hover:text-white'
                }`}
              >
                {tp.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sizing Results Dashboard Hero Grid */}
      <div className="bg-black border border-[#00FF41]/40 p-4 sm:p-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 transform translate-x-4 -translate-y-4 w-32 h-32 bg-[#00FF41]/5 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-[#222] pb-4">
          <div>
            <span className="text-[10px] text-gray-500 uppercase tracking-widest block font-bold">
              SUGGESTED OPTIMAL POSITION SIZE
            </span>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl sm:text-3xl font-black text-[#00FF41] tracking-tight">
                ${calculations.finalPositionDollar.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-sm font-bold text-gray-300">
                USDT ({calculations.positionPctOfEquity.toFixed(1)}% of Portfolio)
              </span>
            </div>
            <div className="text-xs text-gray-400 mt-1 flex items-center space-x-2">
              <span>Token Quantity:</span>
              <strong className="text-white">
                {calculations.tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${selectedGem?.ticker}
              </strong>
              {calculations.isCapped && (
                <span className="text-[10px] px-1.5 py-0.2 bg-amber-500/20 text-amber-400 border border-amber-500/40">
                  ⚠️ Capped at {maxAllocationCapPct}% Max Portfolio Allocation
                </span>
              )}
            </div>
          </div>

          {/* Action Snipe Trigger */}
          <div className="flex items-center space-x-2">
            <button
              id="btn-apply-position-sizer-snipe"
              type="button"
              onClick={handleApplyToSniper}
              className="px-4 py-2.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs uppercase flex items-center space-x-2 transition-transform active:scale-95 shadow-[0_0_15px_rgba(0,255,65,0.3)]"
            >
              <Zap className="w-4 h-4 fill-black" />
              <span>Snipe With Calculated Size (${calculations.finalPositionDollar.toFixed(0)})</span>
            </button>
          </div>
        </div>

        {/* Visual Allocation & Risk/Reward Comparative Bar */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold uppercase">
            <span>Portfolio Allocation Bar</span>
            <span>
              Risked: <span className="text-red-400">-${calculations.actualLossOnSL.toFixed(2)}</span> ({riskPctPerTrade}%) | Potential: <span className="text-[#00FF41]">+{calculations.expectedProfitDollar.toFixed(2)}</span> (+{calculations.tpGainPct.toFixed(0)}%)
            </span>
          </div>

          <div className="h-3.5 w-full bg-[#1A1A1A] border border-[#333] flex overflow-hidden">
            {/* Risk Portion */}
            <div 
              style={{ width: `${Math.min(100, (calculations.actualLossOnSL / effectiveAccountEquity) * 100 * 3)}%` }} 
              className="bg-red-500/80 hover:bg-red-500 transition-all"
              title={`Max Risk Loss: $${calculations.actualLossOnSL.toFixed(2)}`}
            />
            {/* Position Size (Excluding Risk) */}
            <div 
              style={{ width: `${Math.min(100, (calculations.finalPositionDollar / effectiveAccountEquity) * 100)}%` }} 
              className="bg-[#00FF41]/40 border-r border-[#00FF41]"
              title={`Position Size: $${calculations.finalPositionDollar.toFixed(2)}`}
            />
            {/* Remaining Equity */}
            <div className="bg-[#111] flex-1" />
          </div>

          <div className="flex items-center justify-between text-[9px] text-gray-500">
            <span>0%</span>
            <span>Position: {calculations.positionPctOfEquity.toFixed(1)}%</span>
            <span>Max Cap: {maxAllocationCapPct}%</span>
            <span>100% Equity</span>
          </div>
        </div>

        {/* Detailed Metrics Data Matrix */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-[#222] text-xs">
          <div className="bg-[#121212] p-2.5 border border-[#222]">
            <div className="text-[9px] text-gray-500 uppercase">Max Downside Loss</div>
            <div className="text-sm font-bold text-red-400">
              -${calculations.actualLossOnSL.toFixed(2)}
            </div>
            <div className="text-[9px] text-gray-400">Exactly {riskPctPerTrade}% of Account</div>
          </div>

          <div className="bg-[#121212] p-2.5 border border-[#222]">
            <div className="text-[9px] text-gray-500 uppercase">Target Upside Profit</div>
            <div className="text-sm font-bold text-[#00FF41]">
              +${calculations.expectedProfitDollar.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </div>
            <div className="text-[9px] text-gray-400">+{calculations.tpGainPct.toFixed(0)}% ROI</div>
          </div>

          <div className="bg-[#121212] p-2.5 border border-[#222]">
            <div className="text-[9px] text-gray-500 uppercase">Risk to Reward (R:R)</div>
            <div className="text-sm font-bold text-[#D4AF37]">
              1 : {calculations.riskToRewardRatio.toFixed(2)}
            </div>
            <div className="text-[9px] text-[#00FF41]">
              {calculations.riskToRewardRatio >= 3 ? 'SUPERIOR ASYMMETRY ✅' : 'FAVORABLE ✅'}
            </div>
          </div>

          <div className="bg-[#121212] p-2.5 border border-[#222]">
            <div className="text-[9px] text-gray-500 uppercase">Half-Kelly Suggestion</div>
            <div className="text-sm font-bold text-white">
              {calculations.halfKellyPct > 0 ? `${calculations.halfKellyPct.toFixed(1)}%` : '0%'}
            </div>
            <div className="text-[9px] text-gray-400">At {winRateEstPct}% Estimated Win-rate</div>
          </div>
        </div>
      </div>

      {/* Advanced Position Constraints & Portfolio Controls */}
      <div className="bg-[#151515] p-3.5 border border-[#262626] space-y-3">
        <div className="text-xs font-bold text-white uppercase flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Safety Constraints & Allocation Limits</span>
          </span>
          <span className="text-[10px] text-gray-400">
            Max Single Position Cap: <strong className="text-[#00FF41]">{maxAllocationCapPct}%</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[10px] text-gray-400 uppercase mb-1">
              Max Portfolio Allocation Cap (% of Total Equity)
            </label>
            <input
              type="range"
              min="5"
              max="50"
              step="5"
              value={maxAllocationCapPct}
              onChange={(e) => setMaxAllocationCapPct(parseInt(e.target.value, 10))}
              className="w-full accent-[#00FF41]"
            />
            <div className="flex justify-between text-[9px] text-gray-500 mt-1">
              <span>5% (Conservative)</span>
              <span>25% (Standard)</span>
              <span>50% (Concentrated)</span>
            </div>
          </div>

          <div>
            <label className="block text-[10px] text-gray-400 uppercase mb-1">
              Historical Win-Rate Estimate (% for Kelly Formula)
            </label>
            <input
              type="range"
              min="40"
              max="80"
              step="5"
              value={winRateEstPct}
              onChange={(e) => setWinRateEstPct(parseInt(e.target.value, 10))}
              className="w-full accent-[#D4AF37]"
            />
            <div className="flex justify-between text-[9px] text-gray-500 mt-1">
              <span>40% (Strict)</span>
              <span>60% (Base System)</span>
              <span>80% (High Conviction)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
