import React from 'react';
import { ELIMINATED_CANDIDATES } from '../data/goldenGerms';
import { ShieldAlert, XCircle, AlertOctagon, CheckCircle2, ShieldCheck } from 'lucide-react';

export const EliminationLog: React.FC = () => {
  return (
    <div className="space-y-4">
      
      {/* Brutal Rules Manifest */}
      <div className="bg-[#121212] border border-red-500/40 p-4 shadow-xl">
        <div className="flex items-center space-x-3 mb-2.5">
          <div className="w-7 h-7 bg-red-500/10 border border-red-500/40 flex items-center justify-center text-red-400">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
              THE 5 BRUTAL ELIMINATION RULES (ZERO-TOLERANCE FILTER)
            </h3>
            <p className="text-[10px] text-gray-400 font-mono">
              98.6% of scanned tokens fail these institutional filters immediately:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-mono pt-1">
          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">RULE 1: CAP CEILING</span>
            <p className="text-gray-400 mt-1 text-[10px]">Market Cap must be ≤ $200M. Instantly PASS any token above $200M (limited upside multiplier).</p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">RULE 2: LIQUIDITY FLOOR</span>
            <p className="text-gray-400 mt-1 text-[10px]">DEX/CEX Liquidity must be ≥ $500k. Protects against severe slippage and low-depth traps.</p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">RULE 3: TEAM CREDIBILITY</span>
            <p className="text-gray-400 mt-1 text-[10px]">Founders must be doxxed, possess verified past exits, or have Tier-1 VC pedigree.</p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">RULE 4: UNLOCK SAFETY</span>
            <p className="text-gray-400 mt-1 text-[10px]">Pass immediately if token has &gt;40% supply unlock scheduled within 30 days.</p>
          </div>

          <div className="bg-black p-2.5 border border-[#222]">
            <span className="text-red-400 font-bold text-[11px]">RULE 5: HONEYPOT & AUDIT</span>
            <p className="text-gray-400 mt-1 text-[10px]">Zero malicious mints, proxy trapdoors, or copied vulnerabilities. 100% clean audit.</p>
          </div>

          <div className="bg-black p-2.5 border border-[#D4AF37]/30">
            <span className="text-[#D4AF37] font-bold text-[11px]">RULE 6: SMART MONEY CONFIRMATION</span>
            <p className="text-gray-400 mt-1 text-[10px]">Must have ≥ 2 confirmed signals: Smart money net inflow, &gt;200% volume surge, or tagged VC/CEX wallets.</p>
          </div>
        </div>
      </div>

      {/* Eliminated Tokens Table */}
      <div className="bg-[#121212] border border-[#333] p-4 shadow-xl">
        <h3 className="text-xs font-bold text-white font-mono mb-3 flex items-center gap-2 uppercase tracking-wider">
          <XCircle className="w-3.5 h-3.5 text-red-400" />
          <span>RECENTLY SCANNED & ELIMINATED CANDIDATES LOG</span>
        </h3>

        <div className="space-y-1.5 font-mono text-xs">
          {ELIMINATED_CANDIDATES.map((item, idx) => (
            <div 
              key={idx}
              className="p-2.5 bg-black border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-gray-700 transition-colors"
            >
              <div className="flex items-center space-x-2.5">
                <span className="w-5 h-5 bg-red-500/10 border border-red-500/40 text-red-400 flex items-center justify-center font-bold text-[10px]">
                  ✕
                </span>
                <div>
                  <div className="text-white font-bold text-xs">
                    ${item.ticker} <span className="text-gray-400 font-normal">({item.name})</span>
                  </div>
                  <div className="text-gray-500 text-[10px]">
                    MC: {item.mc} | Liquidity: {item.liquidity}
                  </div>
                </div>
              </div>

              <div className="text-red-400 text-xs sm:text-right font-mono">
                {item.reason}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
