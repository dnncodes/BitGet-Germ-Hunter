import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { Flame, ChevronDown, ChevronUp, Compass, BarChart3 } from 'lucide-react';
import { GermSnapshot, ScanRun } from '../engine/scanTypes';

interface NarrativeVelocityChartProps {
  snapshots?: GermSnapshot[];
  scanRun?: ScanRun | null;
}

interface ChainDistributionRow {
  chain: string;
  count: number;
  qualifiedCount: number;
  blockedCount: number;
  totalLiquidityUsd: number;
  sharePct: number;
  color: string;
  topSymbols: string[];
}

const CHAIN_COLORS: Record<string, string> = {
  Solana: '#00FF41',
  Base: '#3B82F6',
  Ethereum: '#D4AF37',
  Arbitrum: '#A855F7',
  BSC: '#F59E0B',
  Polygon: '#EC4899',
  Optimism: '#EF4444',
};

function fmtUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

export const NarrativeVelocityChart: React.FC<NarrativeVelocityChartProps> = ({
  snapshots = [],
  scanRun = null,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const chainRows = useMemo<ChainDistributionRow[]>(() => {
    const map = new Map<string, GermSnapshot[]>();
    for (const snap of snapshots) {
      const key = snap.chain || 'Other';
      const arr = map.get(key) || [];
      arr.push(snap);
      map.set(key, arr);
    }

    const total = snapshots.length || 1;
    return Array.from(map.entries())
      .map(([chain, items]) => {
        const sorted = [...items].sort((a, b) => b.compositeScore - a.compositeScore);
        return {
          chain,
          count: items.length,
          qualifiedCount: items.filter((s) => s.status === 'QUALIFIED').length,
          blockedCount: items.filter((s) => s.status === 'DISQUALIFIED' || s.status === 'CONFLICTED').length,
          totalLiquidityUsd: items.reduce((acc, s) => acc + (s.liquidityUsd || 0), 0),
          sharePct: Number(((items.length / total) * 100).toFixed(1)),
          color: CHAIN_COLORS[chain] || '#64748B',
          topSymbols: sorted.slice(0, 4).map((s) => s.symbol),
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [snapshots]);

  const topChain = chainRows[0] || null;
  const qualifiedCount = snapshots.filter((s) => s.status === 'QUALIFIED').length;
  const blockedCount = snapshots.filter((s) => s.status === 'DISQUALIFIED' || s.status === 'CONFLICTED').length;
  const macroRegime = scanRun?.macroRegime?.regime || 'UNVERIFIED';

  return (
    <div id="narrative-velocity-header-widget" className="w-full max-w-full border-b border-[#222] bg-[#0E0E0E] text-xs font-mono overflow-x-clip">
      {/* Live Run Telemetry Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0">
          <div className="flex items-center space-x-1.5 bg-[#141414] px-2 py-0.5 border border-[#333] shrink-0">
            <Flame className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-[10px] font-bold text-white uppercase tracking-wider">
              LIVE SCAN DISTRIBUTION
            </span>
          </div>

          <div className="hidden sm:flex items-center space-x-3 text-[10px] text-gray-400 truncate tabular-nums">
            <span className="truncate">
              Top Chain:{' '}
              <strong className="text-[#00FF41]">
                {topChain ? `${topChain.chain} (${topChain.sharePct}%)` : 'Awaiting live scan'}
              </strong>
            </span>
            <span className="text-[#333]">|</span>
            <span className="hidden md:inline truncate">
              Gates:{' '}
              <strong className="text-white">
                {qualifiedCount} Qualified · {blockedCount} Blocked
              </strong>
            </span>
            <span className="hidden lg:inline text-[#333]">|</span>
            <span className="hidden lg:inline truncate">
              Macro: <strong className="text-[#D4AF37]">{macroRegime}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          {/* Live Chain Counts */}
          <div className="hidden lg:flex items-center space-x-1.5 text-[9px] tabular-nums">
            {chainRows.slice(0, 5).map((item) => (
              <span
                key={item.chain}
                style={{ borderColor: `${item.color}40`, color: item.color }}
                className="px-1.5 py-0.5 bg-black/50 border"
              >
                {item.chain}: {item.count}
              </span>
            ))}
          </div>

          <button
            id="btn-toggle-narrative-velocity"
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="px-2 sm:px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#262626] border border-[#333] hover:border-[#D4AF37] text-gray-200 hover:text-white text-[10px] flex items-center space-x-1 transition-all cursor-pointer shrink-0"
          >
            <BarChart3 className="w-3 h-3 text-[#D4AF37] shrink-0" />
            <span className="hidden sm:inline">{isOpen ? 'COLLAPSE BREAKDOWN' : 'EXPAND LIVE BREAKDOWN'}</span>
            <span className="sm:hidden">{isOpen ? 'HIDE' : 'CHAINS'}</span>
            {isOpen ? <ChevronUp className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
          </button>
        </div>
      </div>

      {/* Expanded Live Chain Distribution Visualizer */}
      {isOpen && (
        <div className="border-t border-[#1C1C1C] bg-[#080808] p-4 max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-2 border-b border-[#1E1E1E]">
            <div>
              <div className="flex items-center space-x-2">
                <Compass className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                  Live Multi-Chain Universe &amp; Fail-Closed Gate Breakdown
                </h3>
              </div>
              <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                Computed strictly from Run {scanRun?.runId || 'pending'} ({snapshots.length} live discovered contracts). Zero static historical percentages.
              </p>
            </div>
          </div>

          {chainRows.length === 0 ? (
            <div className="p-6 text-center bg-black border border-[#222] text-gray-400 text-xs">
              Waiting for live scan universe to populate multi-chain telemetry.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-black border border-[#222] p-3">
                <div className="flex items-center justify-between text-[10px] font-mono text-gray-400 mb-2">
                  <span>LIVE DISCOVERED CONTRACTS BY CHAIN</span>
                  <span className="text-[#00FF41]">{snapshots.length} Total Contracts</span>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chainRows} layout="vertical" margin={{ top: 4, right: 24, left: 20, bottom: 4 }}>
                      <XAxis type="number" stroke="#555" tick={{ fill: '#888', fontSize: 10 }} />
                      <YAxis type="category" dataKey="chain" stroke="#555" tick={{ fill: '#ccc', fontSize: 10 }} width={80} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload as ChainDistributionRow;
                          return (
                            <div className="bg-[#121212] border border-[#333] p-2 text-[10px] font-mono shadow-2xl">
                              <div className="font-bold text-white">{row.chain}</div>
                              <div className="text-[#00FF41]">
                                Discovered: {row.count} ({row.sharePct}%)
                              </div>
                              <div className="text-gray-300">
                                Qualified: {row.qualifiedCount} · Blocked: {row.blockedCount}
                              </div>
                              <div className="text-[#D4AF37]">
                                Pooled Liq: {fmtUsdCompact(row.totalLiquidityUsd)}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="count" radius={[0, 3, 3, 0]}>
                        {chainRows.map((entry) => (
                          <Cell key={entry.chain} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-black border border-[#222] p-3 space-y-2 tabular-nums">
                <div className="text-[10px] text-gray-500 uppercase font-bold">CHAIN GATE SUMMARY</div>
                {chainRows.map((row) => (
                  <div key={row.chain} className="p-2 bg-[#121212] border border-[#222] text-[10px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold" style={{ color: row.color }}>
                        {row.chain}
                      </span>
                      <span className="text-gray-300">
                        {row.qualifiedCount} Pass / {row.blockedCount} Blocked
                      </span>
                    </div>
                    <div className="text-gray-500 flex items-center justify-between">
                      <span>Liq: {fmtUsdCompact(row.totalLiquidityUsd)}</span>
                      <span className="truncate max-w-[140px]">
                        {row.topSymbols.map((s) => `$${s}`).join(', ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
