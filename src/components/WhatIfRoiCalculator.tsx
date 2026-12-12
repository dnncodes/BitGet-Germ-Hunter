import React, { useState } from 'react';
import { GoldenGerm } from '../types';
import { Calculator, DollarSign, TrendingUp, Sparkles, HelpCircle } from 'lucide-react';

interface WhatIfRoiCalculatorProps {
  gem: GoldenGerm;
}

interface TargetTier {
  multiplier: number;
  label: string;
  badge: string;
}

const TARGET_TIERS: TargetTier[] = [
  { multiplier: 5, label: '5x Target', badge: 'Conservative Target' },
  { multiplier: 10, label: '10x Target', badge: 'Mid-Cycle Bull' },
  { multiplier: 20, label: '20x Target', badge: 'Narrative Run' },
  { multiplier: 50, label: '50x Target', badge: 'Top-Tier DePIN/AI' },
  { multiplier: 100, label: '100x Moonshot', badge: 'Unicorn Supercycle' },
];

export const WhatIfRoiCalculator: React.FC<WhatIfRoiCalculatorProps> = ({ gem }) => {
  const [investment, setInvestment] = useState<number>(1000);
  const [customMultiplier, setCustomMultiplier] = useState<number>(15);

  const tokenPrice = gem.current_price > 0 ? gem.current_price : 0.001;
  const currentMc = gem.market_cap > 0 ? gem.market_cap : 1000000;
  const tokensAcquired = investment > 0 && tokenPrice > 0 ? investment / tokenPrice : 0;

  const formatUsd = (val: number) => {
    if (val >= 1000000000) return `$${(val / 1000000000).toFixed(2)}B`;
    if (val >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatPrice = (val: number) => {
    if (val < 0.001) return `$${val.toFixed(6)}`;
    if (val < 1) return `$${val.toFixed(4)}`;
    return `$${val.toFixed(2)}`;
  };

  return (
    <div className="bg-[#151515] border border-[#333] p-3.5 space-y-3 font-mono">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-2">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 bg-[#D4AF37] text-black flex items-center justify-center font-bold">
            <Calculator className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <span>'WHAT-IF' ASYMMETRIC ROI CALCULATOR</span>
              <span className="text-[10px] px-1.5 py-0.2 bg-black text-[#D4AF37] border border-[#D4AF37]/40">
                ${gem.ticker}
              </span>
            </div>
            <div className="text-[10px] text-gray-400">
              Live Token Price: <strong className="text-white">${tokenPrice}</strong> | Market Cap: <strong className="text-[#D4AF37]">{formatUsd(currentMc)}</strong>
            </div>
          </div>
        </div>

        {/* Tokens acquired badge */}
        <div className="text-left sm:text-right text-[10px] bg-black px-2.5 py-1 border border-[#222]">
          <span className="text-gray-400">TOKENS ACQUIRED: </span>
          <strong className="text-[#00FF41]">
            {tokensAcquired.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${gem.ticker}
          </strong>
        </div>
      </div>

      {/* Investment Input & Quick Preset Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-black p-2.5 border border-[#222]">
        <div className="sm:col-span-6">
          <label className="block text-[10px] text-gray-400 uppercase font-bold mb-1">
            INITIAL INVESTMENT AMOUNT (USD)
          </label>
          <div className="relative">
            <DollarSign className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              min="1"
              max="10000000"
              step="50"
              value={investment || ''}
              onChange={(e) => setInvestment(Math.max(0, Number(e.target.value)))}
              className="w-full pl-7 pr-3 py-1.5 bg-[#121212] border border-[#333] text-white font-bold text-xs focus:outline-none focus:border-[#D4AF37]"
              placeholder="e.g. 1000"
            />
          </div>
        </div>

        {/* Presets */}
        <div className="sm:col-span-6 flex items-center space-x-1.5 flex-wrap gap-y-1">
          <span className="text-[9px] text-gray-500 uppercase">PRESETS:</span>
          {[250, 500, 1000, 2500, 5000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setInvestment(amt)}
              className={`px-2 py-1 text-[10px] font-bold border transition-colors ${
                investment === amt
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#121212] text-gray-300 border-[#333] hover:border-gray-500 hover:text-white'
              }`}
            >
              ${amt.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      {/* Simple ROI Gains Table */}
      <div className="overflow-x-auto border border-[#222]">
        <table className="w-full text-left text-[11px] font-mono border-collapse">
          <thead>
            <tr className="bg-black border-b border-[#333] text-[9px] text-gray-400 uppercase">
              <th className="py-2 px-3">Target Multiplier</th>
              <th className="py-2 px-3">Implied Token Price</th>
              <th className="py-2 px-3">Implied Market Cap</th>
              <th className="py-2 px-3">Portfolio Value</th>
              <th className="py-2 px-3">Net Profit</th>
              <th className="py-2 px-3 text-right">ROI (%)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222]">
            {TARGET_TIERS.map((tier) => {
              const targetPrice = tokenPrice * tier.multiplier;
              const targetMc = currentMc * tier.multiplier;
              const portfolioVal = investment * tier.multiplier;
              const netProfit = portfolioVal - investment;
              const roiPercent = (tier.multiplier - 1) * 100;

              return (
                <tr 
                  key={tier.multiplier}
                  className="hover:bg-[#1A1A1A] transition-colors"
                >
                  <td className="py-2.5 px-3">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-[#D4AF37] text-xs">
                        {tier.multiplier}x
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 bg-black text-gray-400 border border-[#333] hidden sm:inline-block">
                        {tier.badge}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-white font-medium">
                    {formatPrice(targetPrice)}
                  </td>

                  <td className="py-2.5 px-3 text-gray-300">
                    {formatUsd(targetMc)}
                  </td>

                  <td className="py-2.5 px-3 font-bold text-white">
                    ${portfolioVal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </td>

                  <td className="py-2.5 px-3 font-bold text-[#00FF41]">
                    +${netProfit.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </td>

                  <td className="py-2.5 px-3 text-right font-black text-[#00FF41]">
                    +{roiPercent.toLocaleString()}%
                  </td>
                </tr>
              );
            })}

            {/* Custom Multiplier Row */}
            <tr className="bg-black/60 border-t border-[#D4AF37]/40">
              <td className="py-2.5 px-3">
                <div className="flex items-center space-x-1.5">
                  <span className="text-[10px] text-purple-400 font-bold">CUSTOM:</span>
                  <input
                    type="number"
                    min="2"
                    max="1000"
                    value={customMultiplier}
                    onChange={(e) => setCustomMultiplier(Math.max(1, Number(e.target.value)))}
                    className="w-12 px-1 py-0.5 bg-[#121212] border border-[#444] text-purple-300 text-xs font-bold text-center focus:outline-none focus:border-purple-400"
                  />
                  <span className="text-purple-400 font-bold text-xs">x</span>
                </div>
              </td>

              <td className="py-2.5 px-3 text-purple-200">
                {formatPrice(tokenPrice * customMultiplier)}
              </td>

              <td className="py-2.5 px-3 text-purple-200">
                {formatUsd(currentMc * customMultiplier)}
              </td>

              <td className="py-2.5 px-3 font-bold text-purple-300">
                ${(investment * customMultiplier).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </td>

              <td className="py-2.5 px-3 font-bold text-purple-400">
                +${((investment * customMultiplier) - investment).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </td>

              <td className="py-2.5 px-3 text-right font-black text-purple-400">
                +{((customMultiplier - 1) * 100).toLocaleString()}%
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer Insight */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[9px] text-gray-500 pt-1">
        <span>
          💡 <strong className="text-gray-400">Asymmetric Thesis:</strong> At 100x, ${gem.ticker} reaches {formatUsd(currentMc * 100)} market cap based on current circulating supply.
        </span>
        <span className="text-gray-600">Strictly for Scenario Modeling</span>
      </div>
    </div>
  );
};
