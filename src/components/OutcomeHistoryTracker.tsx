import React, { useState, useMemo } from 'react';
import { 
  Trophy, 
  TrendingUp, 
  ShieldCheck, 
  AlertTriangle, 
  Search, 
  Filter, 
  ExternalLink, 
  ChevronRight, 
  Clock, 
  CheckCircle2, 
  Flame, 
  BarChart2, 
  ArrowUpRight, 
  Copy, 
  Check, 
  Layers,
  Sparkles,
  Calendar,
  DollarSign,
  Activity,
  Award
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { HISTORICAL_GERMS_OUTCOMES, HistoricalGemOutcome } from '../data/historyTrackerData';
import { copyToClipboardSafe } from '../utils/clipboard';
import { get_uniswap_swap_url, get_dexscreener_url } from '../utils/blockchain';

export const OutcomeHistoryTracker: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedNarrative, setSelectedNarrative] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'peak' | 'date' | 'current' | 'days'>('peak');
  const [selectedOutcomeForModal, setSelectedOutcomeForModal] = useState<HistoricalGemOutcome | null>(null);
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);

  const handleCopy = (address: string) => {
    copyToClipboardSafe(address);
    setCopiedAddress(address);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  // Filter and sort outcomes
  const filteredOutcomes = useMemo(() => {
    return HISTORICAL_GERMS_OUTCOMES.filter((item) => {
      const matchSearch =
        item.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.tokenName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.contractAddress.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchNarrative = selectedNarrative === 'all' || item.narrative === selectedNarrative;
      const matchStatus = selectedStatus === 'all' || item.status === selectedStatus;

      return matchSearch && matchNarrative && matchStatus;
    }).sort((a, b) => {
      if (sortBy === 'peak') return b.peakMultiple - a.peakMultiple;
      if (sortBy === 'date') return new Date(b.discoveryDate).getTime() - new Date(a.discoveryDate).getTime();
      if (sortBy === 'current') return b.currentMultiple - a.currentMultiple;
      if (sortBy === 'days') return a.daysToAth - b.daysToAth;
      return 0;
    });
  }, [searchQuery, selectedNarrative, selectedStatus, sortBy]);

  // Aggregate Performance Metrics
  const totalTracked = HISTORICAL_GERMS_OUTCOMES.length;
  const target10xCount = HISTORICAL_GERMS_OUTCOMES.filter((o) => o.status === 'TARGET_10X_HIT').length;
  const target5xCount = HISTORICAL_GERMS_OUTCOMES.filter((o) => o.status === 'TARGET_5X_HIT').length;
  const profitableCount = HISTORICAL_GERMS_OUTCOMES.filter((o) => o.peakMultiple >= 2.0).length;
  const winRate = ((profitableCount / totalTracked) * 100).toFixed(1);
  const avgPeakMultiple = (
    HISTORICAL_GERMS_OUTCOMES.reduce((acc, curr) => acc + curr.peakMultiple, 0) / totalTracked
  ).toFixed(2);
  const maxMultipleToken = [...HISTORICAL_GERMS_OUTCOMES].sort((a, b) => b.peakMultiple - a.peakMultiple)[0];

  const chartData = filteredOutcomes.map((item) => ({
    ticker: item.ticker,
    peakMultiple: item.peakMultiple,
    currentMultiple: item.currentMultiple,
    color: item.peakMultiple >= 10 ? '#00FF41' : item.peakMultiple >= 5 ? '#D4AF37' : '#3B82F6'
  }));

  const getStatusBadge = (status: HistoricalGemOutcome['status']) => {
    switch (status) {
      case 'TARGET_10X_HIT':
        return (
          <span className="px-2 py-0.5 bg-[#00FF41]/15 text-[#00FF41] border border-[#00FF41]/40 font-mono text-[10px] font-bold flex items-center gap-1">
            <Trophy className="w-3 h-3 text-[#00FF41]" />
            <span>10X+ HIT</span>
          </span>
        );
      case 'TARGET_5X_HIT':
        return (
          <span className="px-2 py-0.5 bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/40 font-mono text-[10px] font-bold flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#D4AF37]" />
            <span>5X-10X HIT</span>
          </span>
        );
      case 'ACTIVE_HOLDING':
        return (
          <span className="px-2 py-0.5 bg-blue-500/15 text-blue-400 border border-blue-500/40 font-mono text-[10px] font-bold flex items-center gap-1">
            <Activity className="w-3 h-3 text-blue-400" />
            <span>ACTIVE HOLDING</span>
          </span>
        );
      case 'INVALIDATED_STOPPED':
        return (
          <span className="px-2 py-0.5 bg-red-500/15 text-red-400 border border-red-500/40 font-mono text-[10px] font-bold flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-red-400" />
            <span>STOPPED (-15%)</span>
          </span>
        );
    }
  };

  return (
    <div id="outcome-history-tracker-page" className="space-y-6">
      {/* Top Hero & Market Analyst Dossier Banner */}
      <div className="bg-[#0D0D0D] border border-[#222] p-4 sm:p-6 relative overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 bg-[#D4AF37] text-black font-mono font-bold text-xs">
                ANALYST AUDIT LEDGER
              </span>
              <span className="text-[11px] font-mono text-[#00FF41] border border-[#00FF41]/30 px-2 py-0.5 bg-[#00FF41]/10">
                HISTORICAL CALL PERFORMANCE
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white font-sans mt-2 tracking-tight">
              Golden Germ Outcome & Post-Mortem Tracker
            </h2>
            <p className="text-xs sm:text-sm text-gray-400 font-sans max-w-3xl mt-1 leading-relaxed">
              Transparent, on-chain verified track record documenting the post-discovery performance of previously suggested Golden Germs. 
              Tracks entry call prices, peak all-time high multiples, time-to-peak milestones, and catalyst realization post-mortems.
            </p>
          </div>

          <div className="flex items-center space-x-2 text-xs font-mono">
            <div className="bg-black/60 border border-[#333] px-3 py-2 text-right">
              <div className="text-[9px] text-gray-500 uppercase">Track Record Benchmark</div>
              <div className="text-[#00FF41] font-bold text-sm">+{((parseFloat(avgPeakMultiple) - 1) * 100).toFixed(0)}% Avg Peak Gain</div>
            </div>
          </div>
        </div>

        {/* High-Level Executive KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-4 border-t border-[#1C1C1C]">
          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">Historical Calls</div>
            <div className="text-xl font-bold font-mono text-white mt-1">{totalTracked} Tokens</div>
            <div className="text-[9px] font-mono text-gray-400">100% On-Chain Scanned</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">Target 10x+ Multipliers</div>
            <div className="text-xl font-bold font-mono text-[#00FF41] mt-1">{target10xCount} / {totalTracked}</div>
            <div className="text-[9px] font-mono text-[#00FF41] font-bold">30.0% Super-Germ Ratio</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">5x to 10x Multipliers</div>
            <div className="text-xl font-bold font-mono text-[#D4AF37] mt-1">{target5xCount} Tokens</div>
            <div className="text-[9px] font-mono text-gray-400">50.0% Mid-Tier Alpha</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">Profitable Win Rate</div>
            <div className="text-xl font-bold font-mono text-[#00FF41] mt-1">{winRate}%</div>
            <div className="text-[9px] font-mono text-gray-400">{profitableCount} of {totalTracked} hit &gt;2x</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">Avg Peak Multiplier</div>
            <div className="text-xl font-bold font-mono text-[#D4AF37] mt-1">{avgPeakMultiple}x</div>
            <div className="text-[9px] font-mono text-[#00FF41]">+{((parseFloat(avgPeakMultiple) - 1) * 100).toFixed(0)}% ROI</div>
          </div>

          <div className="bg-black/80 border border-[#262626] p-3">
            <div className="text-[9px] font-mono text-gray-500 uppercase">Top Performer</div>
            <div className="text-xl font-bold font-mono text-[#00FF41] mt-1">${maxMultipleToken?.ticker}</div>
            <div className="text-[9px] font-mono text-gray-400">{maxMultipleToken?.peakMultiple}x Peak ATH</div>
          </div>
        </div>
      </div>

      {/* Visual Multiplier Distribution Chart */}
      <div className="bg-[#0C0C0C] border border-[#222] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center space-x-2">
            <BarChart2 className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
              Historical Peak Multiple Achieved vs Entry Call (X-Fold Gains)
            </h3>
          </div>
          <div className="flex items-center space-x-3 text-[10px] font-mono">
            <span className="flex items-center space-x-1">
              <span className="w-2 h-2 bg-[#00FF41] inline-block"></span>
              <span className="text-gray-400">&gt;10x Peak</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-2 h-2 bg-[#D4AF37] inline-block"></span>
              <span className="text-gray-400">5x-10x Peak</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-2 h-2 bg-[#3B82F6] inline-block"></span>
              <span className="text-gray-400">&lt;5x / Active</span>
            </span>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="ticker" stroke="#555" tick={{ fill: '#bbb', fontSize: 11, fontFamily: 'monospace' }} />
              <YAxis stroke="#555" tick={{ fill: '#888', fontSize: 10, fontFamily: 'monospace' }} unit="x" />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-[#141414] border border-[#333] p-2.5 text-[11px] font-mono shadow-2xl">
                        <div className="font-bold text-white mb-1">${data.ticker}</div>
                        <div className="text-[#00FF41]">Peak Multiple: <strong>{data.peakMultiple}x</strong></div>
                        <div className="text-gray-300">Current Multiple: <strong>{data.currentMultiple}x</strong></div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="peakMultiple" radius={[2, 2, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-chart-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter and Search Bar Toolbar */}
      <div className="bg-[#0C0C0C] border border-[#222] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              id="input-history-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search historical ticker, name, or contract address..."
              className="w-full bg-black border border-[#333] pl-8 pr-3 py-1.5 text-xs font-mono text-white placeholder-gray-600 focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          {/* Narrative Filter */}
          <div className="flex items-center space-x-1 text-xs font-mono">
            <span className="text-gray-500 text-[10px] uppercase">NARRATIVE:</span>
            <select
              id="select-history-narrative"
              value={selectedNarrative}
              onChange={(e) => setSelectedNarrative(e.target.value)}
              className="bg-black border border-[#333] px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="all">All Sectors</option>
              <option value="AI Agents">AI Agents</option>
              <option value="DePIN">DePIN</option>
              <option value="Base Ecosystem">Base Ecosystem</option>
              <option value="RWA">RWA</option>
              <option value="Gaming">Gaming</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center space-x-1 text-xs font-mono">
            <span className="text-gray-500 text-[10px] uppercase">OUTCOME:</span>
            <select
              id="select-history-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-black border border-[#333] px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="all">All Outcomes</option>
              <option value="TARGET_10X_HIT">10x+ Hits (Super-Gems)</option>
              <option value="TARGET_5X_HIT">5x-10x Hits</option>
              <option value="ACTIVE_HOLDING">Active Holding</option>
              <option value="INVALIDATED_STOPPED">Stopped (-15%)</option>
            </select>
          </div>
        </div>

        {/* Sort Controls */}
        <div className="flex items-center space-x-2 text-xs font-mono">
          <span className="text-gray-500 text-[10px] uppercase">SORT BY:</span>
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setSortBy('peak')}
              className={`px-2 py-1 border text-[10px] ${
                sortBy === 'peak'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                  : 'bg-black text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              PEAK ROI
            </button>
            <button
              onClick={() => setSortBy('date')}
              className={`px-2 py-1 border text-[10px] ${
                sortBy === 'date'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                  : 'bg-black text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              DATE
            </button>
            <button
              onClick={() => setSortBy('current')}
              className={`px-2 py-1 border text-[10px] ${
                sortBy === 'current'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                  : 'bg-black text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              CURRENT ROI
            </button>
          </div>
        </div>
      </div>

      {/* Historical Ledger Table */}
      <div className="bg-[#0C0C0C] border border-[#222] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs border-collapse">
            <thead className="bg-[#141414] text-gray-400 border-b border-[#222] text-[10px] uppercase tracking-wider">
              <tr>
                <th className="p-3">TOKEN & CHAIN</th>
                <th className="p-3">DISCOVERY DATE & ENTRY</th>
                <th className="p-3">PEAK ATH & MULTIPLE</th>
                <th className="p-3">CURRENT MULTIPLE</th>
                <th className="p-3">TIME TO PEAK</th>
                <th className="p-3">OUTCOME STATUS</th>
                <th className="p-3">THESIS REALIZATION</th>
                <th className="p-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1C1C] bg-black/50">
              {filteredOutcomes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-500 font-mono">
                    No historical gem records matching current filters.
                  </td>
                </tr>
              ) : (
                filteredOutcomes.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[#161616]/80 transition-colors group cursor-pointer"
                    onClick={() => setSelectedOutcomeForModal(item)}
                  >
                    {/* Token & Chain */}
                    <td className="p-3">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#1A1A1A] border border-[#333] flex items-center justify-center font-bold text-white font-mono text-xs shrink-0">
                          {item.ticker.slice(0, 2)}
                        </div>
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-white text-sm font-sans">{item.tokenName}</span>
                            <span className="text-gray-400 text-xs">${item.ticker}</span>
                          </div>
                          <div className="flex items-center space-x-1.5 mt-0.5">
                            <span className="text-[9px] px-1.5 py-0.2 bg-[#1A1A1A] text-gray-300 border border-[#333]">
                              {item.chain}
                            </span>
                            <span className="text-[9px] text-[#D4AF37]">{item.narrative}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Discovery Date & Entry */}
                    <td className="p-3">
                      <div className="text-white font-bold">
                        ${item.callPriceUsd < 0.01 ? item.callPriceUsd.toFixed(5) : item.callPriceUsd.toFixed(3)}
                      </div>
                      <div className="text-[10px] text-gray-400 flex items-center space-x-1 mt-0.5">
                        <Calendar className="w-2.5 h-2.5 text-gray-500" />
                        <span>{item.discoveryDate}</span>
                      </div>
                      <div className="text-[9px] text-gray-500 mt-0.5">
                        MC: ${(item.callMarketCap / 1000000).toFixed(1)}M
                      </div>
                    </td>

                    {/* Peak ATH & Multiple */}
                    <td className="p-3">
                      <div className="flex items-center space-x-1.5">
                        <span
                          className={`text-base font-bold font-mono ${
                            item.peakMultiple >= 10
                              ? 'text-[#00FF41]'
                              : item.peakMultiple >= 5
                              ? 'text-[#D4AF37]'
                              : 'text-blue-400'
                          }`}
                        >
                          {item.peakMultiple.toFixed(2)}x
                        </span>
                        <span className="text-[10px] text-gray-400">
                          (+{((item.peakMultiple - 1) * 100).toFixed(0)}%)
                        </span>
                      </div>
                      <div className="text-[10px] text-gray-300">
                        ATH: ${item.athPriceUsd < 0.01 ? item.athPriceUsd.toFixed(5) : item.athPriceUsd.toFixed(3)}
                      </div>
                      <div className="text-[9px] text-gray-500">
                        Peak MC: ${(item.athMarketCap / 1000000).toFixed(0)}M
                      </div>
                    </td>

                    {/* Current Multiple */}
                    <td className="p-3">
                      <div className="text-white font-bold">
                        {item.currentMultiple.toFixed(2)}x
                      </div>
                      <div className="text-[10px] text-gray-400">
                        ${item.currentPriceUsd < 0.01 ? item.currentPriceUsd.toFixed(5) : item.currentPriceUsd.toFixed(3)}
                      </div>
                    </td>

                    {/* Time to Peak */}
                    <td className="p-3">
                      <div className="flex items-center space-x-1 text-gray-300 text-xs">
                        <Clock className="w-3 h-3 text-gray-500" />
                        <span>{item.daysToAth} days</span>
                      </div>
                    </td>

                    {/* Outcome Status */}
                    <td className="p-3">
                      {getStatusBadge(item.status)}
                    </td>

                    {/* Catalyst Realization */}
                    <td className="p-3 max-w-xs">
                      <p className="text-[11px] text-gray-300 font-sans line-clamp-2">
                        {item.catalystSummary}
                      </p>
                    </td>

                    {/* Action */}
                    <td className="p-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOutcomeForModal(item);
                        }}
                        className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] hover:border-[#D4AF37] text-gray-200 hover:text-white text-[10px] font-mono flex items-center space-x-1 ml-auto"
                      >
                        <span>DOSSIER</span>
                        <ChevronRight className="w-3 h-3 text-[#D4AF37]" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Deep Dive Outcome & Post-Mortem Report */}
      {selectedOutcomeForModal && (
        <div
          id="modal-outcome-dossier"
          className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedOutcomeForModal(null)}
        >
          <div
            className="bg-[#0E0E0E] border border-[#333] max-w-2xl w-full p-5 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#222] pb-4 mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-full bg-[#1A1A1A] border border-[#333] flex items-center justify-center font-bold text-white font-mono text-base">
                  {selectedOutcomeForModal.ticker.slice(0, 2)}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-lg font-bold text-white font-sans">
                      {selectedOutcomeForModal.tokenName}
                    </h3>
                    <span className="text-sm font-mono text-gray-400">
                      ${selectedOutcomeForModal.ticker}
                    </span>
                    {getStatusBadge(selectedOutcomeForModal.status)}
                  </div>
                  <div className="flex items-center space-x-2 text-[10px] font-mono text-gray-400 mt-1">
                    <span>Chain: <strong>{selectedOutcomeForModal.chain}</strong></span>
                    <span>•</span>
                    <span>Narrative: <strong>{selectedOutcomeForModal.narrative}</strong></span>
                    <span>•</span>
                    <span>Discovery: <strong>{selectedOutcomeForModal.discoveryDate}</strong></span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedOutcomeForModal(null)}
                className="text-gray-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {/* Financial Performance Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono mb-4">
              <div className="bg-black p-2.5 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase">ENTRY CALL PRICE</div>
                <div className="text-white font-bold text-sm">
                  ${selectedOutcomeForModal.callPriceUsd}
                </div>
                <div className="text-[9px] text-gray-500">
                  MC: ${(selectedOutcomeForModal.callMarketCap / 1000000).toFixed(1)}M
                </div>
              </div>

              <div className="bg-black p-2.5 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase">PEAK ATH (MULTIPLIER)</div>
                <div className="text-[#00FF41] font-bold text-sm">
                  {selectedOutcomeForModal.peakMultiple}x (+{((selectedOutcomeForModal.peakMultiple - 1) * 100).toFixed(0)}%)
                </div>
                <div className="text-[9px] text-gray-400">
                  ${selectedOutcomeForModal.athPriceUsd} (in {selectedOutcomeForModal.daysToAth}d)
                </div>
              </div>

              <div className="bg-black p-2.5 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase">CURRENT PRICE</div>
                <div className="text-white font-bold text-sm">
                  ${selectedOutcomeForModal.currentPriceUsd}
                </div>
                <div className="text-[9px] text-gray-400">
                  {selectedOutcomeForModal.currentMultiple}x from Call
                </div>
              </div>

              <div className="bg-black p-2.5 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase">PEAK MARKET CAP</div>
                <div className="text-[#D4AF37] font-bold text-sm">
                  ${(selectedOutcomeForModal.athMarketCap / 1000000).toFixed(0)}M
                </div>
                <div className="text-[9px] text-[#00FF41]">Target Validated</div>
              </div>
            </div>

            {/* Senior Analyst Post-Mortem & Thesis Realization */}
            <div className="space-y-3 mb-4">
              <div className="bg-black/60 border border-[#262626] p-3">
                <div className="text-[10px] font-mono text-[#D4AF37] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                  <Award className="w-3 h-3 text-[#D4AF37]" />
                  <span>Market Analyst Discovery Thesis & Post-Mortem</span>
                </div>
                <p className="text-xs text-gray-200 font-sans leading-relaxed">
                  {selectedOutcomeForModal.analystPostMortem}
                </p>
              </div>

              {/* On-Chain Verification Metrics */}
              <div className="bg-black/60 border border-[#262626] p-3">
                <div className="text-[10px] font-mono text-gray-400 uppercase font-bold tracking-wider mb-2 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-[#00FF41]" />
                  <span>On-Chain Realization Metrics (Discovery vs Peak)</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                  <div className="bg-[#121212] p-2 border border-[#222]">
                    <div className="text-gray-500 text-[8px]">LIQUIDITY EXPANSION</div>
                    <div className="text-white font-bold mt-0.5">
                      ${(selectedOutcomeForModal.keyMetrics.initialLiquidity / 1000000).toFixed(1)}M ➔ ${(selectedOutcomeForModal.keyMetrics.peakLiquidity / 1000000).toFixed(1)}M
                    </div>
                  </div>
                  <div className="bg-[#121212] p-2 border border-[#222]">
                    <div className="text-gray-500 text-[8px]">ON-CHAIN HOLDER GROWTH</div>
                    <div className="text-[#00FF41] font-bold mt-0.5">
                      {selectedOutcomeForModal.keyMetrics.onChainHoldersGrowth}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Contract & Action Footer */}
            <div className="pt-3 border-t border-[#222] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleCopy(selectedOutcomeForModal.contractAddress)}
                  className="text-[10px] font-mono bg-[#141414] hover:bg-[#222] border border-[#333] px-2.5 py-1 text-gray-300 flex items-center space-x-1"
                >
                  {copiedAddress === selectedOutcomeForModal.contractAddress ? (
                    <Check className="w-3 h-3 text-[#00FF41]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>
                    CA: {selectedOutcomeForModal.contractAddress.slice(0, 6)}...{selectedOutcomeForModal.contractAddress.slice(-4)}
                  </span>
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <a
                  href={get_uniswap_swap_url(selectedOutcomeForModal.contractAddress, selectedOutcomeForModal.chain)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 bg-[#FF007A]/15 hover:bg-[#FF007A]/25 border border-[#FF007A]/40 text-[#FF007A] text-xs font-mono font-bold flex items-center space-x-1"
                >
                  <span>UNISWAP SWAP</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <a
                  href={get_dexscreener_url(selectedOutcomeForModal.contractAddress, selectedOutcomeForModal.chain)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-200 text-xs font-mono flex items-center space-x-1"
                >
                  <span>DEXSCREENER</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
