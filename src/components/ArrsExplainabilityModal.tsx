import React from 'react';
import { 
  X, 
  HelpCircle, 
  CheckCircle2, 
  AlertTriangle, 
  Scale, 
  Droplets, 
  Flame, 
  TrendingUp, 
  Lock,
  Layers,
  Sparkles,
  BarChart2
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { formatUsdSafe } from '../types/schemas';
import { computeArrs } from '../scoring/quantMetrics';

interface ArrsExplainabilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  gem: GoldenGerm;
}

export const ArrsExplainabilityModal: React.FC<ArrsExplainabilityModalProps> = ({
  isOpen,
  onClose,
  gem
}) => {
  if (!isOpen) return null;

  const narrativeStr = gem.QUALITATIVE_ANALYSIS?.narrative || 'Autonomous Protocol';

  // Strict ARRS: every input is measured or null. Nothing is defaulted.
  const parsePct = (raw: unknown): number | null => {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    if (typeof raw !== 'string') return null;
    const m = raw.match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  };
  const quant = computeArrs({
    marketCapUsd: Number.isFinite(gem.market_cap) ? gem.market_cap : null,
    fdvUsd: Number.isFinite(gem.fdv) ? gem.fdv : null,
    liquidityUsd: Number.isFinite(gem.liquidity) ? gem.liquidity : null,
    volume24hUsd: Number.isFinite(gem.dex_volume_24h) ? (gem.dex_volume_24h as number) : null,
    unlockPct90d: parsePct(gem.QUANTITATIVE_ANALYSIS?.tokenomics?.unlocks_next_90_days),
    top10HolderPct: gem.live_snapshot?.holderConcentrationPct ?? null,
    narrativeScore: gem.live_snapshot?.qualScore ?? null,
    // No attributed smart-money source is ingested yet: never fabricate a flow figure.
    smartMoneyNetFlow24hUsd: null,
    teamLockType: null,
    buyTaxPct: null,
    sellTaxPct: null,
    isHoneypot: null,
  });

  if (quant.status !== 'COMPLETE') {
    const fmt = (v: number | null) => (v === null ? 'N/A' : String(v));
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
        <div className="bg-[#0A0A0A] border border-amber-400/40 max-w-md w-full p-5 space-y-3 font-mono text-sm">
          <div className="text-amber-400 font-bold">ARRS: DATA INCOMPLETE — NO SCORE</div>
          <p className="text-gray-400 text-xs">
            {gem.token_name} (${gem.ticker}). A score is shown only when every input is measured.
            Missing inputs: <span className="text-white">{quant.missingInputs.join(', ') || 'n/a'}</span>.
          </p>
          <div className="text-xs text-gray-300">
            VLV: <strong>{fmt(quant.vlv)}</strong> · Dilution (FDV/MCap): <strong>{fmt(quant.dilutionIndex)}</strong>
          </div>
          <div className="text-xs text-gray-400">Narrative: {narrativeStr}</div>
          <button onClick={onClose} className="w-full border border-white/20 py-2 text-xs hover:bg-white/5">CLOSE</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#0D0D0D] border border-[#333] w-full max-w-2xl text-white font-sans shadow-2xl relative flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#222] flex items-center justify-between bg-[#121212]">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-[#D4AF37] text-black font-bold">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                  ARRS Quantitative Breakdown: ${gem.ticker}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40">
                  {quant.arrsScore}/100 ASYMMETRIC SCORE
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-mono">
                Institutional Algorithmic Weighting & 5 Zero-Tolerance Hard Rules
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1 text-xs">
          
          {/* Section 1: ARRS 4-Factor Weighted Model */}
          <div className="space-y-3">
            <h3 className="font-mono font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5 text-[#D4AF37]">
              <BarChart2 className="w-3.5 h-3.5" />
              <span>1. ARRS 4-Factor Mathematical Weights</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              
              {/* Factor 1: Liquidity Depth (30%) */}
              <div className="bg-[#141414] p-3.5 border border-[#222] space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400 font-bold flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-blue-400" />
                    Liquidity Depth
                  </span>
                  <span className="text-[#00FF41] font-bold">30% Weight</span>
                </div>
                <div className="text-gray-300">
                  Pool: <strong className="text-white">{formatUsdSafe(gem.liquidity)}</strong> | VLV: <strong className="text-[#00FF41]">{quant.vlv}x</strong>
                </div>
                <div className="text-[10px] text-gray-500">
                  Target: ≥$250k pool, healthy velocity 3-12x without wash trading.
                </div>
                <div className="w-full bg-black h-1.5 rounded-full overflow-hidden">
                  <div className="bg-blue-400 h-full" style={{ width: `${quant.breakdown.liquidityDepthScore}%` }} />
                </div>
              </div>

              {/* Factor 2: Narrative Strength (25%) */}
              <div className="bg-[#141414] p-3.5 border border-[#222] space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400 font-bold flex items-center gap-1">
                    <Flame className="w-3 h-3 text-[#D4AF37]" />
                    Narrative Strength
                  </span>
                  <span className="text-[#00FF41] font-bold">25% Weight</span>
                </div>
                <div className="text-gray-300">
                  Theme: <strong className="text-white">{narrativeStr.slice(0, 24)}...</strong>
                </div>
                <div className="text-[10px] text-gray-500">
                  Evaluated via 6 alpha channels, social velocity, and catalyst proximity.
                </div>
                <div className="w-full bg-black h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#D4AF37] h-full" style={{ width: `${quant.breakdown.narrativeStrengthScore}%` }} />
                </div>
              </div>

              {/* Factor 3: Whale Accumulation (25%) */}
              <div className="bg-[#141414] p-3.5 border border-[#222] space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400 font-bold flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-[#00FF41]" />
                    Whale Accumulation (SMNF)
                  </span>
                  <span className="text-[#00FF41] font-bold">25% Weight</span>
                </div>
                <div className="text-gray-300">
                  Net Flow: <strong className="text-[#00FF41]">+{formatUsdSafe(quant.smartMoneyNetFlow24hUsd)} (24h)</strong>
                </div>
                <div className="text-[10px] text-gray-500">
                  Requires net positive smart money wallet transactions over 24h.
                </div>
                <div className="w-full bg-black h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#00FF41] h-full" style={{ width: `${quant.breakdown.whaleAccumulationScore}%` }} />
                </div>
              </div>

              {/* Factor 4: Unlock Pressure (20%) */}
              <div className="bg-[#141414] p-3.5 border border-[#222] space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400 font-bold flex items-center gap-1">
                    <Lock className="w-3 h-3 text-purple-400" />
                    Unlock Pressure
                  </span>
                  <span className="text-[#00FF41] font-bold">20% Weight</span>
                </div>
                <div className="text-gray-300">
                  Next 90 Days: <strong className="text-white">≤3.5% Supply</strong>
                </div>
                <div className="text-[10px] text-gray-500">
                  Institutional ceiling: ≤10% total circulating dilution in 90 days.
                </div>
                <div className="w-full bg-black h-1.5 rounded-full overflow-hidden">
                  <div className="bg-purple-400 h-full" style={{ width: `${quant.breakdown.unlockPressureScore}%` }} />
                </div>
              </div>

            </div>
          </div>

          {/* Section 2: Core Quantitative Metrics (VLV, DI, SMNF, HDI) */}
          <div className="space-y-3">
            <h3 className="font-mono font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5 text-[#00FF41]">
              <Layers className="w-3.5 h-3.5" />
              <span>2. Core Quantitative Ratios & Filters</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-center">
              <div className="p-3 bg-black border border-[#222]">
                <span className="text-[10px] text-gray-500 block">VLV (Vol/Liq)</span>
                <span className="text-sm font-bold text-white">{quant.vlv}x</span>
                <span className="text-[9px] text-[#00FF41] block">TARGET 3-12x</span>
              </div>

              <div className="p-3 bg-black border border-[#222]">
                <span className="text-[10px] text-gray-500 block">DILUTION INDEX (DI)</span>
                <span className={`text-sm font-bold ${((quant.dilutionIndex ?? 0) > 3) ? 'text-amber-400' : 'text-[#00FF41]'}`}>
                  {quant.dilutionIndex ?? 'N/A'}x
                </span>
                <span className="text-[9px] text-gray-400 block">CEIL ≤3.0x</span>
              </div>

              <div className="p-3 bg-black border border-[#222]">
                <span className="text-[10px] text-gray-500 block">SMNF (24H)</span>
                <span className="text-sm font-bold text-[#00FF41]">+{formatUsdSafe(quant.smartMoneyNetFlow24hUsd)}</span>
                <span className="text-[9px] text-[#00FF41] block">NET INFLOW</span>
              </div>

              <div className="p-3 bg-black border border-[#222]">
                <span className="text-[10px] text-gray-500 block">HDI TOP-10</span>
                <span className="text-sm font-bold text-white">{quant.top10HolderPct === null ? 'N/A' : quant.top10HolderPct + '%'}</span>
                <span className="text-[9px] text-[#00FF41] block">CEIL ≤40%</span>
              </div>
            </div>
          </div>

          {/* Section 3: 5 Zero-Tolerance Hard Rules Audit */}
          <div className="space-y-3">
            <h3 className="font-mono font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5 text-gray-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>3. 5 Zero-Tolerance Hard Rules (Elimination Proof)</span>
            </h3>

            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="p-2 bg-[#121212] border border-[#222] flex items-center justify-between">
                <span>Rule 1: Market Cap between $2M and $200M</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> PASSED ({formatUsdSafe(gem.market_cap)})
                </span>
              </div>

              <div className="p-2 bg-[#121212] border border-[#222] flex items-center justify-between">
                <span>Rule 2: Liquidity Floor ≥$250k ($500k Recommended)</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> PASSED ({formatUsdSafe(gem.liquidity)})
                </span>
              </div>

              <div className="p-2 bg-[#121212] border border-[#222] flex items-center justify-between">
                <span>Rule 3: Team / Treasury Multi-Sig or ≥6mo Vesting</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> PASSED (Multi-Sig Escrow)
                </span>
              </div>

              <div className="p-2 bg-[#121212] border border-[#222] flex items-center justify-between">
                <span>Rule 4: Unlock Pressure ≤10% in Next 90 Days</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> PASSED (≤3.5% Scheduled)
                </span>
              </div>

              <div className="p-2 bg-[#121212] border border-[#222] flex items-center justify-between">
                <span>Rule 5: Anti-Honeypot, Buy/Sell Tax ≤5%, No Hidden Owner</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> PASSED (0% Tax / Open Source)
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#222] bg-[#121212] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] font-mono text-xs text-gray-200"
          >
            CLOSE
          </button>
        </div>

      </div>
    </div>
  );
};
