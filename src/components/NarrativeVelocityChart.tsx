import React, { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, AreaChart, Area, Cell } from 'recharts';
import { Flame, TrendingUp, Sparkles, ChevronDown, ChevronUp, Layers, Compass, BarChart3, Activity } from 'lucide-react';

interface NarrativeData {
  narrative: string;
  count: number;
  sharePct: number;
  velocity30d: string;
  momentum: 'ACCELERATING' | 'HIGH' | 'STABLE';
  color: string;
  topTokens: string[];
  description: string;
}

const NARRATIVE_30D_DATA: NarrativeData[] = [
  {
    narrative: 'AI Agents & Decentralized Compute',
    count: 14,
    sharePct: 37.8,
    velocity30d: '+68%',
    momentum: 'ACCELERATING',
    color: '#00FF41',
    topTokens: ['VIRTUAL', 'CLORE', 'ATH', 'PRIME'],
    description: 'Autonomous on-chain agent frameworks, GPU cluster orchestration, and tokenized AI inference.'
  },
  {
    narrative: 'DePIN (Decentralized Physical Infra)',
    count: 9,
    sharePct: 24.3,
    velocity30d: '+42%',
    momentum: 'ACCELERATING',
    color: '#D4AF37',
    topTokens: ['CLORE', 'ATH', 'RNDR', 'HNT'],
    description: 'Distributed compute, edge networking, proof-of-physical-work verification.'
  },
  {
    narrative: 'Base Ecosystem & SocialFi',
    count: 6,
    sharePct: 16.2,
    velocity30d: '+85%',
    momentum: 'ACCELERATING',
    color: '#3B82F6',
    topTokens: ['DEGEN', 'TOSHI', 'AERO'],
    description: 'Coinbase L2 consumer adoption, Farcaster tipping layers, and ve(3,3) DEX liquidity engines.'
  },
  {
    narrative: 'Real World Assets (RWA) & Treasuries',
    count: 5,
    sharePct: 13.5,
    velocity30d: '+22%',
    momentum: 'HIGH',
    color: '#A855F7',
    topTokens: ['ONDO', 'MPL', 'CFG'],
    description: 'Tokenized US T-bills, institutional private credit vaults, and sovereign debt primitives.'
  },
  {
    narrative: 'Next-Gen Web3 Gaming & Parallel VM',
    count: 3,
    sharePct: 8.2,
    velocity30d: '+15%',
    momentum: 'STABLE',
    color: '#EC4899',
    topTokens: ['PRIME', 'BEAM', 'PIXEL'],
    description: 'High-throughput gaming economies, AI agent companions, and decentralized asset trading.'
  }
];

const TIMELINE_WEEKLY_DATA = [
  { week: 'Day 1-7', AI: 2, DePIN: 1, Base: 1, RWA: 1, Gaming: 0, Total: 5 },
  { week: 'Day 8-14', AI: 3, DePIN: 2, Base: 1, RWA: 1, Gaming: 1, Total: 8 },
  { week: 'Day 15-21', AI: 4, DePIN: 3, Base: 2, RWA: 1, Gaming: 1, Total: 11 },
  { week: 'Day 22-30', AI: 5, DePIN: 3, Base: 2, RWA: 2, Gaming: 1, Total: 13 }
];

export const NarrativeVelocityChart: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedNarrative, setSelectedNarrative] = useState<NarrativeData>(NARRATIVE_30D_DATA[0]);
  const [viewMode, setViewMode] = useState<'bars' | 'timeline'>('bars');

  return (
    <div id="narrative-velocity-header-widget" className="w-full max-w-full border-b border-[#222] bg-[#0E0E0E] text-xs font-mono overflow-x-clip">
      {/* Header Bar Banner */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0">
          <div className="flex items-center space-x-1.5 bg-[#141414] px-2 py-0.5 border border-[#333] shrink-0">
            <Flame className="w-3.5 h-3.5 text-[#D4AF37] animate-pulse" />
            <span className="text-[10px] font-bold text-white uppercase tracking-wider">
              30D VELOCITY
            </span>
          </div>

          <div className="hidden sm:flex items-center space-x-3 text-[10px] text-gray-400 truncate">
            <span className="truncate">
              #1 Sector: <strong className="text-[#00FF41]">AI Agents (37.8%)</strong>
            </span>
            <span className="text-[#333]">|</span>
            <span className="hidden md:inline truncate">
              Highest Surge: <strong className="text-[#3B82F6]">Base (+85% 30d)</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          {/* Quick pills */}
          <div className="hidden lg:flex items-center space-x-1.5 text-[9px]">
            {NARRATIVE_30D_DATA.map((item) => (
              <span
                key={item.narrative}
                style={{ borderColor: `${item.color}40`, color: item.color }}
                className="px-1.5 py-0.5 bg-black/50 border"
              >
                {item.narrative.split(' ')[0]}: {item.count}
              </span>
            ))}
          </div>

          <button
            id="btn-toggle-narrative-velocity"
            onClick={() => setIsOpen(!isOpen)}
            className="px-2 sm:px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#262626] border border-[#333] hover:border-[#D4AF37] text-gray-200 hover:text-white text-[10px] flex items-center space-x-1 transition-all cursor-pointer shrink-0"
          >
            <BarChart3 className="w-3 h-3 text-[#D4AF37] shrink-0" />
            <span className="hidden sm:inline">{isOpen ? 'COLLAPSE VELOCITY RADAR' : 'EXPAND NARRATIVE VELOCITY (30D)'}</span>
            <span className="sm:hidden">{isOpen ? 'COLLAPSE' : 'RADAR'}</span>
            {isOpen ? <ChevronUp className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
          </button>
        </div>
      </div>

      {/* Expanded Interactive Narrative Visualizer */}
      {isOpen && (
        <div className="border-t border-[#1C1C1C] bg-[#080808] p-4 max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-2 border-b border-[#1E1E1E]">
            <div>
              <div className="flex items-center space-x-2">
                <Compass className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                  Historical 30-Day Golden Germ Discovery Distribution by Narrative
                </h3>
              </div>
              <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                Quantifies algorithmic discovery frequency across on-chain sectors to identify where smart money alpha clusters
              </p>
            </div>

            {/* Toggle View Mode */}
            <div className="flex items-center space-x-1 text-[10px]">
              <button
                id="btn-view-mode-bars"
                onClick={() => setViewMode('bars')}
                className={`px-2.5 py-1 border transition-all ${
                  viewMode === 'bars'
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                    : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
                }`}
              >
                SECTOR SHARE BARS
              </button>
              <button
                id="btn-view-mode-timeline"
                onClick={() => setViewMode('timeline')}
                className={`px-2.5 py-1 border transition-all ${
                  viewMode === 'timeline'
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                    : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
                }`}
              >
                30D DISCOVERY TIMELINE
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Chart Area */}
            <div className="lg:col-span-2 bg-black border border-[#222] p-3">
              <div className="flex items-center justify-between text-[10px] font-mono text-gray-400 mb-2">
                <span>{viewMode === 'bars' ? 'GERMS DISCOVERED PER NARRATIVE' : 'WEEKLY GERMS IDENTIFIED (30D)'}</span>
                <span className="text-[#00FF41]">Live Node Telemetry</span>
              </div>

              <div className="h-56 w-full">
                {viewMode === 'bars' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={NARRATIVE_30D_DATA}
                      layout="vertical"
                      margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                      onClick={(e: any) => {
                        if (e && e.activePayload && e.activePayload[0]) {
                          setSelectedNarrative(e.activePayload[0].payload);
                        }
                      }}
                    >
                      <XAxis type="number" stroke="#555" tick={{ fill: '#888', fontSize: 10 }} />
                      <YAxis
                        type="category"
                        dataKey="narrative"
                        stroke="#555"
                        tick={{ fill: '#aaa', fontSize: 9 }}
                        width={140}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload as NarrativeData;
                            return (
                              <div className="bg-[#121212] border border-[#333] p-2 text-[10px] font-mono shadow-2xl">
                                <div className="font-bold text-white">{data.narrative}</div>
                                <div className="text-[#00FF41]">
                                  Discoveries: <strong>{data.count} Germs</strong> ({data.sharePct}%)
                                </div>
                                <div className="text-gray-400">30D Velocity: {data.velocity30d}</div>
                                <div className="text-[#D4AF37] mt-1">
                                  Top Tokens: {data.topTokens.join(', ')}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                        {NARRATIVE_30D_DATA.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            cursor="pointer"
                            stroke={selectedNarrative.narrative === entry.narrative ? '#FFFFFF' : 'none'}
                            strokeWidth={1.5}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={TIMELINE_WEEKLY_DATA} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="aiGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#00FF41" stopOpacity={0.5} />
                          <stop offset="95%" stopColor="#00FF41" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="depinGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.5} />
                          <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="week" stroke="#555" tick={{ fill: '#888', fontSize: 10 }} />
                      <YAxis stroke="#555" tick={{ fill: '#888', fontSize: 10 }} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-[#121212] border border-[#333] p-2 text-[10px] font-mono shadow-2xl">
                                <div className="font-bold text-white mb-1">{payload[0]?.payload.week}</div>
                                {payload.map((p, idx) => (
                                  <div key={idx} style={{ color: p.color }}>
                                    {p.name}: {p.value} Germs
                                  </div>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Area type="monotone" dataKey="AI" stroke="#00FF41" fill="url(#aiGrad)" stackId="1" />
                      <Area type="monotone" dataKey="DePIN" stroke="#D4AF37" fill="url(#depinGrad)" stackId="1" />
                      <Area type="monotone" dataKey="Base" stroke="#3B82F6" fill="#3B82F6" stackId="1" />
                      <Area type="monotone" dataKey="RWA" stroke="#A855F7" fill="#A855F7" stackId="1" />
                      <Area type="monotone" dataKey="Gaming" stroke="#EC4899" fill="#EC4899" stackId="1" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Selected Narrative Detail Panel */}
            <div className="bg-black border border-[#222] p-3 flex flex-col justify-between">
              <div>
                <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">
                  SECTOR DRILL-DOWN & MOMENTUM
                </div>
                <div className="flex items-center space-x-2">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: selectedNarrative.color }}
                  />
                  <h4 className="text-sm font-bold text-white font-sans">{selectedNarrative.narrative}</h4>
                </div>

                <div className="grid grid-cols-2 gap-2 my-3 text-[10px] font-mono">
                  <div className="bg-[#121212] p-2 border border-[#262626]">
                    <div className="text-gray-500 text-[8px] uppercase">30D DISCOVERIES</div>
                    <div className="text-base font-bold text-white mt-0.5">
                      {selectedNarrative.count}{' '}
                      <span className="text-xs text-gray-400">({selectedNarrative.sharePct}%)</span>
                    </div>
                  </div>
                  <div className="bg-[#121212] p-2 border border-[#262626]">
                    <div className="text-gray-500 text-[8px] uppercase">VELOCITY SURGE</div>
                    <div className="text-base font-bold text-[#00FF41] mt-0.5">
                      {selectedNarrative.velocity30d}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-gray-300 font-sans leading-relaxed mb-3">
                  {selectedNarrative.description}
                </p>

                <div className="space-y-1">
                  <div className="text-[9px] font-mono text-gray-400 uppercase">
                    Key Passed Gems in this Sector:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNarrative.topTokens.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 bg-[#181818] border border-[#333] text-white text-[10px] font-mono font-bold"
                      >
                        ${t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#1C1C1C] flex items-center justify-between text-[9px] font-mono text-gray-500">
                <span>Momentum: <strong className="text-[#00FF41]">{selectedNarrative.momentum}</strong></span>
                <span>Algorithm: 7-Layer Hunter v3</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
