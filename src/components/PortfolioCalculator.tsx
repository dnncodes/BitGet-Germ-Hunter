import React, { useState } from 'react';
import { Sparkles, Calculator, Wallet, TrendingUp, ShieldAlert, ArrowRight, DollarSign } from 'lucide-react';
import { GOLDEN_GERMS_DATABASE } from '../data/goldenGerms';

export const PortfolioCalculator: React.FC = () => {
  const [portfolioSize, setPortfolioSize] = useState<number>(10000);
  const [selectedTokenId, setSelectedTokenId] = useState<string>(GOLDEN_GERMS_DATABASE[0].id);

  const selectedGem = GOLDEN_GERMS_DATABASE.find(g => g.id === selectedTokenId) || GOLDEN_GERMS_DATABASE[0];

  const suggestedPercent = selectedGem.id === 'gg-1' ? 5.0 : 4.0;
  const allocationAmount = (portfolioSize * suggestedPercent) / 100;
  const tokenQuantity = allocationAmount / selectedGem.current_price;

  // Invalidation Stop-loss at 28%
  const maxLoss = allocationAmount * 0.28;
  const stopLossPrice = selectedGem.current_price * (1 - 0.28);

  // Targets
  const target3xValue = allocationAmount * 3;
  const target7xValue = allocationAmount * 7;
  const target15xValue = allocationAmount * 15;

  return (
    <div className="space-y-4">
      
      <div className="bg-[#121212] border border-[#333] p-5 shadow-xl">
        <div className="flex items-center space-x-2 text-[#D4AF37] font-mono text-[10px] uppercase font-bold mb-1.5">
          <Calculator className="w-3.5 h-3.5" />
          <span>ASYMMETRIC POSITION SIZING & PROFIT LADDER MATRIX</span>
        </div>
        <h2 className="text-lg font-bold text-white font-sans tracking-tight">
          Risk-Adjusted Portfolio Allocation Model
        </h2>
        <p className="text-xs text-gray-400 mt-1 font-mono">
          Strict institutional risk rules: Maximum 5% allocation per gem. Scale entries across 3 tranches with mathematical invalidation rules.
        </p>

        {/* Inputs */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
              Total High-Risk Portfolio Capital ($)
            </label>
            <div className="relative">
              <DollarSign className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                value={portfolioSize}
                onChange={(e) => setPortfolioSize(Math.max(100, Number(e.target.value)))}
                className="w-full pl-8 pr-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
              Select Golden Germ Opportunity
            </label>
            <select
              value={selectedTokenId}
              onChange={(e) => setSelectedTokenId(e.target.value)}
              className="w-full px-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {GOLDEN_GERMS_DATABASE.map((gem) => (
                <option key={gem.id} value={gem.id}>
                  ${gem.ticker} - {gem.token_name} ({gem.chain}) [Rank #{gem.audit.rank}]
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Calculation Cards */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
          <div className="bg-black p-3 border border-[#222]">
            <div className="text-gray-500 uppercase text-[9px]">RECOMMENDED MAX ALLOCATION ({suggestedPercent}%)</div>
            <div className="text-[#D4AF37] font-bold text-lg mt-0.5">
              ${allocationAmount.toLocaleString()} USD
            </div>
            <div className="text-gray-400 text-[10px] mt-0.5">
              ≈ {tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${selectedGem.ticker}
            </div>
          </div>

          <div className="bg-black p-3 border border-red-900/50">
            <div className="text-gray-500 uppercase text-[9px]">MAX RISK (-28% HARD INVALIDATION)</div>
            <div className="text-red-400 font-bold text-lg mt-0.5">
              -${maxLoss.toLocaleString()} USD
            </div>
            <div className="text-gray-400 text-[10px] mt-0.5">
              Hard Stop at ${stopLossPrice.toFixed(4)}
            </div>
          </div>

          <div className="bg-black p-3 border border-[#00FF41]/30">
            <div className="text-gray-500 uppercase text-[9px]">CONSERVATIVE TARGET GAIN (3X)</div>
            <div className="text-[#00FF41] font-bold text-lg mt-0.5">
              +${(target3xValue - allocationAmount).toLocaleString()} USD
            </div>
            <div className="text-gray-400 text-[10px] mt-0.5">
              Total Value: ${target3xValue.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Profit-Taking Ladder Step Blueprint */}
        <div className="mt-4 p-3 bg-black border border-[#333]">
          <h4 className="text-[10px] font-mono uppercase font-bold text-[#D4AF37] mb-2 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>INSTITUTIONAL 4-TIER PROFIT TAKING LADDER</span>
          </h4>

          <div className="space-y-1.5 text-xs font-mono">
            <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-gray-300 text-[11px]">
                <strong className="text-[#00FF41]">Tier 1 (3x Surge):</strong> Take out initial principal (100% risk-free moonbag established).
              </span>
              <span className="text-[#00FF41] font-bold text-[11px]">Sell 33.3% at ${(selectedGem.current_price * 3).toFixed(4)}</span>
            </div>

            <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-gray-300 text-[11px]">
                <strong className="text-[#D4AF37]">Tier 2 (7x Surge):</strong> Lock in heavy upside profits on CEX listing announcement.
              </span>
              <span className="text-[#D4AF37] font-bold text-[11px]">Sell 33.3% at ${(selectedGem.current_price * 7).toFixed(4)}</span>
            </div>

            <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-gray-300 text-[11px]">
                <strong className="text-purple-400">Tier 3 (15x Supercycle):</strong> Ride remainder for vertical discovery & trail stops.
              </span>
              <span className="text-purple-400 font-bold text-[11px]">Hold remaining 33.4% moonbag</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
