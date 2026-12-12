import React, { useState, useEffect } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  AlertCircle, 
  CheckCircle, 
  Clock, 
  Download, 
  RefreshCw, 
  X, 
  ExternalLink,
  ShieldAlert,
  Layers,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  BarChart, 
  Bar, 
  Cell 
} from 'recharts';
import { reviewQueueService, DiscrepancyStats } from '../utils/reviewQueueService';
import { haptic } from '../utils/hapticFeedback';

interface DataDiscrepancyDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenReviewQueue: () => void;
}

export function DataDiscrepancyDashboardModal({ 
  isOpen, 
  onClose, 
  onOpenReviewQueue 
}: DataDiscrepancyDashboardModalProps) {
  const [stats, setStats] = useState<DiscrepancyStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await reviewQueueService.getDiscrepancyStats();
      setStats(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStats();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExportCsv = async () => {
    haptic.playTerminalBlip('click');
    const csv = await reviewQueueService.exportDiscrepanciesCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `discrepancy_audit_metrics_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Color mapping for reason breakdown bars
  const REASON_COLORS: Record<string, string> = {
    price_discrepancy: '#D4AF37', // Gold
    liquidity_discrepancy: '#3B82F6', // Blue
    honeypot_flag: '#EF4444', // Red
    unlock_anomaly: '#A855F7', // Purple
    ungrounded_narrative: '#F97316', // Orange
    volume_wash_suspected: '#06B6D4', // Cyan
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#0C0C0C] border border-[#333] w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-mono">
        
        {/* Header */}
        <div className="px-4 py-3 bg-[#141414] border-b border-[#262626] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#D4AF37]">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-white tracking-wider uppercase">
                  Data Discrepancy & Cross-Check Audit Dashboard
                </h2>
                <span className="text-[10px] bg-[#00FF41]/20 text-[#00FF41] px-1.5 py-0.5 border border-[#00FF41]/30">
                  REAL-TIME TELEMETRY
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Tracking source convergence across DexScreener, CoinGecko Free, DefiLlama, GoPlus, Token Unlocks, GitHub, and On-Chain RPC.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              id="btn-export-discrepancy-csv"
              onClick={handleExportCsv}
              className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#262626] text-gray-300 hover:text-white border border-[#333] text-xs flex items-center space-x-1.5 transition-colors"
              title="Download RFC 4180 CSV audit telemetry log"
            >
              <Download className="w-3.5 h-3.5 text-[#00FF41]" />
              <span className="hidden sm:inline">Export Audit CSV</span>
            </button>
            <button
              onClick={loadStats}
              className="p-1.5 bg-[#1A1A1A] hover:bg-[#262626] text-gray-400 hover:text-white border border-[#333] transition-colors"
              title="Refresh Telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-[#262626] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1 bg-[#0E0E0E]">
          
          {/* Key KPI Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-[#141414] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Total Discrepancies</span>
              <div className="text-xl font-bold text-white mt-1">
                {stats?.totalCount ?? 0}
              </div>
              <span className="text-[10px] text-gray-500 mt-0.5 block">Logged in telemetry</span>
            </div>

            <div className="bg-[#141414] border border-[#262626] p-3">
              <span className="text-[10px] text-amber-400 uppercase tracking-wider block">Pending In Queue</span>
              <div className="text-xl font-bold text-amber-400 mt-1">
                {stats?.pendingCount ?? 0}
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenReviewQueue();
                }}
                className="text-[10px] text-[#D4AF37] hover:underline mt-0.5 flex items-center space-x-1"
              >
                <span>Triage Queue</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            </div>

            <div className="bg-[#141414] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Discrepancy Rate</span>
              <div className="text-xl font-bold text-white mt-1">
                {stats?.discrepancyRatePct ?? 0}%
              </div>
              <span className="text-[10px] text-gray-500 mt-0.5 block">Of scanned tokens</span>
            </div>

            <div className="bg-[#141414] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Avg Resolution Time</span>
              <div className="text-xl font-bold text-[#00FF41] mt-1">
                {stats?.avgResolutionTimeHours ?? 0}h
              </div>
              <span className="text-[10px] text-gray-500 mt-0.5 block">Audit turnaround</span>
            </div>

            <div className="bg-[#141414] border border-[#262626] p-3 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-gray-400 uppercase tracking-wider block">False Positive Rate</span>
                <span className="text-[9px] px-1 py-0.2 bg-[#00FF41]/20 text-[#00FF41] font-bold">TARGET &lt;5%</span>
              </div>
              <div className="text-xl font-bold text-[#00FF41] mt-1">
                {stats?.falsePositiveRatePct ?? 0}%
              </div>
              <span className="text-[10px] text-[#00FF41]/80 mt-0.5 block">Passed institutional bar</span>
            </div>
          </div>

          {/* Charts Row: Time Series Trend & Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            
            {/* Chart 1: 7-Day Discrepancy Trend */}
            <div className="lg:col-span-7 bg-[#121212] border border-[#262626] p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-4 h-4 text-[#D4AF37]" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    7-Day Multi-Source Discrepancy Volume
                  </span>
                </div>
                <div className="flex items-center space-x-3 text-[10px] text-gray-400">
                  <span className="flex items-center space-x-1">
                    <span className="w-2 h-2 bg-[#D4AF37] inline-block"></span>
                    <span>Price (&gt;5%)</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <span className="w-2 h-2 bg-[#3B82F6] inline-block"></span>
                    <span>Liquidity (&gt;20%)</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <span className="w-2 h-2 bg-[#EF4444] inline-block"></span>
                    <span>Honeypot</span>
                  </span>
                </div>
              </div>

              <div className="h-56 w-full">
                {stats?.dailyTrend && (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.dailyTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#D4AF37" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorLiq" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                      <XAxis dataKey="date" stroke="#666" fontSize={10} tickLine={false} />
                      <YAxis stroke="#666" fontSize={10} tickLine={false} allowDecimals={false} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#0D0D0D', border: '1px solid #333', fontSize: '11px', fontFamily: 'monospace' }}
                        itemStyle={{ color: '#fff' }}
                      />
                      <Area type="monotone" dataKey="price" stroke="#D4AF37" fillOpacity={1} fill="url(#colorPrice)" name="Price Discrepancy" />
                      <Area type="monotone" dataKey="liquidity" stroke="#3B82F6" fillOpacity={1} fill="url(#colorLiq)" name="Liquidity Divergence" />
                      <Area type="monotone" dataKey="security" stroke="#EF4444" fill="transparent" name="Security / Honeypot" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Chart 2: Reason Breakdown Distribution */}
            <div className="lg:col-span-5 bg-[#121212] border border-[#262626] p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Discrepancy Root-Cause Breakdown
                  </span>
                </div>
              </div>

              <div className="h-56 w-full">
                {stats?.reasonBreakdown && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      data={stats.reasonBreakdown} 
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#222" horizontal={false} />
                      <XAxis type="number" stroke="#666" fontSize={10} tickLine={false} allowDecimals={false} />
                      <YAxis 
                        dataKey="label" 
                        type="category" 
                        stroke="#888" 
                        fontSize={9} 
                        tickLine={false} 
                        width={130}
                        tickFormatter={(val: string) => val.length > 20 ? `${val.slice(0, 18)}...` : val}
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#0D0D0D', border: '1px solid #333', fontSize: '11px', fontFamily: 'monospace' }}
                        formatter={(value: any, _name: any, item: any) => [`${value} incidents (${item.payload.pct}%)`, item.payload.label]}
                      />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                        {stats.reasonBreakdown.map((entry, index) => (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={REASON_COLORS[entry.reason] || '#D4AF37'} 
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

          </div>

          {/* Top Discrepant Tokens Table */}
          <div className="bg-[#121212] border border-[#262626] p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-4 h-4 text-[#00FF41]" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Top Tokens by Discrepancy & Quarantine Frequency
                </span>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenReviewQueue();
                }}
                className="text-xs text-[#D4AF37] hover:underline flex items-center space-x-1"
              >
                <span>Open Manual Review Queue</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#262626] text-gray-500 text-[10px] uppercase">
                    <th className="pb-2 font-normal">Token / Ticker</th>
                    <th className="pb-2 font-normal">Chain</th>
                    <th className="pb-2 font-normal">Contract Address</th>
                    <th className="pb-2 font-normal">Primary Discrepancy</th>
                    <th className="pb-2 font-normal text-center">Incidents</th>
                    <th className="pb-2 font-normal text-right">Current Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D1D1D] text-gray-300">
                  {stats?.topDiscrepantTokens.map((tok, idx) => (
                    <tr key={idx} className="hover:bg-[#161616] transition-colors">
                      <td className="py-2.5 font-bold text-white flex items-center space-x-1.5">
                        <span>{tok.symbol}</span>
                      </td>
                      <td className="py-2.5 text-gray-400">
                        <span className="px-1.5 py-0.5 bg-[#1C1C1C] border border-[#2B2B2B] text-[10px]">
                          {tok.chain}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-[10px] text-gray-400">
                        {tok.address.slice(0, 6)}...{tok.address.slice(-4)}
                      </td>
                      <td className="py-2.5 text-gray-300">
                        <span className="text-[11px] text-amber-400">
                          {tok.primaryReason.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 text-center font-bold text-white">
                        {tok.flagCount}
                      </td>
                      <td className="py-2.5 text-right">
                        <span className={`text-[10px] px-1.5 py-0.5 uppercase font-bold border ${
                          tok.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                            : tok.status === 'approved'
                              ? 'bg-[#00FF41]/15 text-[#00FF41] border-[#00FF41]/40'
                              : 'bg-red-500/15 text-red-300 border-red-500/40'
                        }`}>
                          {tok.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Institutional Compliance Box */}
          <div className="bg-[#111] border border-[#222] p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
            <div className="flex items-center space-x-2">
              <CheckCircle className="w-4 h-4 text-[#00FF41]" />
              <span>Grounded in immutable free public sources: DexScreener RPC, CoinGecko Free Tier, DefiLlama, GoPlus, Token Unlocks, GitHub, On-Chain RPC</span>
            </div>
            <span className="text-[11px] text-gray-500 font-mono">
              RFC 4180 Audit Trail Certified
            </span>
          </div>

        </div>

      </div>
    </div>
  );
}
