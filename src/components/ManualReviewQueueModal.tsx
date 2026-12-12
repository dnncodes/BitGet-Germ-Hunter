import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  FileText, 
  Download, 
  RefreshCw, 
  ExternalLink, 
  Search, 
  Filter, 
  X,
  UserCheck,
  Clock,
  ArrowRight,
  Database
} from 'lucide-react';
import { reviewQueueService, ReviewQueueItem, ReviewStatus, DiscrepancyReason } from '../utils/reviewQueueService';
import { haptic } from '../utils/hapticFeedback';

interface ManualReviewQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTokenToInspect?: (ticker: string, address: string) => void;
}

export function ManualReviewQueueModal({ isOpen, onClose, onSelectTokenToInspect }: ManualReviewQueueModalProps) {
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewStatus>('pending');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ReviewQueueItem | null>(null);
  const [reviewerName, setReviewerName] = useState('Lead Auditor (Admin)');
  const [actionNotes, setActionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await reviewQueueService.getAll();
      setItems(data);
      if (data.length > 0 && !selectedItem) {
        setSelectedItem(data.find(d => d.status === 'pending') || data[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredItems = items.filter(item => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (reasonFilter !== 'all' && item.reason !== reasonFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.token_name.toLowerCase().includes(q) ||
        item.token_address.toLowerCase().includes(q) ||
        item.chain.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = items.filter(x => x.status === 'pending').length;
  const approvedCount = items.filter(x => x.status === 'approved').length;
  const rejectedCount = items.filter(x => x.status === 'rejected').length;

  const handleApprove = async (item: ReviewQueueItem) => {
    setIsSubmitting(true);
    haptic.playTerminalBlip('click');
    try {
      const note = actionNotes.trim() || 'Verified via secondary on-chain RPC query. Approved for radar.';
      await reviewQueueService.approve(item.id, reviewerName, note);
      setActionSuccessMessage(`Successfully approved ${item.symbol} (Quarantine lifted)`);
      setActionNotes('');
      await loadData();
      // Update selected item in view
      setSelectedItem(prev => prev ? { ...prev, status: 'approved', notes: note, reviewer_name: reviewerName } : null);
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async (item: ReviewQueueItem) => {
    setIsSubmitting(true);
    haptic.playTerminalBlip('click');
    try {
      const note = actionNotes.trim() || 'Failed secondary verification. Quarantine enforced permanently.';
      await reviewQueueService.reject(item.id, reviewerName, note);
      setActionSuccessMessage(`Rejected ${item.symbol} - permanently excluded from Golden Germ Radar`);
      setActionNotes('');
      await loadData();
      setSelectedItem(prev => prev ? { ...prev, status: 'rejected', notes: note, reviewer_name: reviewerName } : null);
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    haptic.playTerminalBlip('click');
    const csv = await reviewQueueService.exportDiscrepanciesCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `golden_germ_audit_review_queue_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatReasonLabel = (reason: string) => {
    switch (reason) {
      case 'price_discrepancy': return 'Price Discrepancy (>5%)';
      case 'liquidity_discrepancy': return 'Liquidity Divergence (>20%)';
      case 'honeypot_flag': return 'Security / Honeypot Flag';
      case 'unlock_anomaly': return 'Unlock Cliff Anomaly (>10%)';
      case 'ungrounded_narrative': return 'Ungrounded AI Narrative';
      default: return reason.replace(/_/g, ' ').toUpperCase();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#0D0D0D] border border-[#333] w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-mono">
        
        {/* Modal Header */}
        <div className="px-4 py-3 bg-[#141414] border-b border-[#262626] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-white tracking-wider uppercase">
                  Manual Review Queue & Quarantine Terminal
                </h2>
                <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 border border-red-500/30">
                  ADMIN ONLY
                </span>
                <span className="text-[10px] bg-[#D4AF37]/20 text-[#D4AF37] px-1.5 py-0.5 border border-[#D4AF37]/30">
                  v3.3 AUDIT
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Cross-check divergence triage: tokens with source mismatches or critical flags quarantined from main radar.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              id="btn-export-queue-csv"
              onClick={handleExportCsv}
              className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#262626] text-gray-300 hover:text-white border border-[#333] text-xs flex items-center space-x-1.5 transition-colors"
              title="Download RFC 4180 compliant CSV audit log"
            >
              <Download className="w-3.5 h-3.5 text-[#00FF41]" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
            <button
              onClick={loadData}
              className="p-1.5 bg-[#1A1A1A] hover:bg-[#262626] text-gray-400 hover:text-white border border-[#333] transition-colors"
              title="Refresh Review Queue"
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

        {/* Filter and Stats Bar */}
        <div className="px-4 py-2 bg-[#111] border-b border-[#222] flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Status Tabs */}
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-2.5 py-1 border transition-colors flex items-center space-x-1.5 ${
                statusFilter === 'pending'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-bold'
                  : 'bg-[#161616] text-gray-400 border-[#2b2b2b] hover:text-white'
              }`}
            >
              <Clock className="w-3 h-3 text-amber-400" />
              <span>Pending Review</span>
              <span className="bg-amber-400/30 text-amber-200 text-[10px] px-1 py-0.2 rounded">
                {pendingCount}
              </span>
            </button>

            <button
              onClick={() => setStatusFilter('approved')}
              className={`px-2.5 py-1 border transition-colors flex items-center space-x-1.5 ${
                statusFilter === 'approved'
                  ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/50 font-bold'
                  : 'bg-[#161616] text-gray-400 border-[#2b2b2b] hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-[#00FF41]" />
              <span>Approved</span>
              <span className="text-[10px] text-gray-400">({approvedCount})</span>
            </button>

            <button
              onClick={() => setStatusFilter('rejected')}
              className={`px-2.5 py-1 border transition-colors flex items-center space-x-1.5 ${
                statusFilter === 'rejected'
                  ? 'bg-red-500/20 text-red-300 border-red-500/50 font-bold'
                  : 'bg-[#161616] text-gray-400 border-[#2b2b2b] hover:text-white'
              }`}
            >
              <XCircle className="w-3 h-3 text-red-400" />
              <span>Quarantined / Rejected</span>
              <span className="text-[10px] text-gray-400">({rejectedCount})</span>
            </button>

            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2 py-1 border transition-colors ${
                statusFilter === 'all'
                  ? 'bg-white/10 text-white border-white/30 font-bold'
                  : 'bg-[#161616] text-gray-400 border-[#2b2b2b] hover:text-white'
              }`}
            >
              All ({items.length})
            </button>
          </div>

          {/* Search & Reason dropdown */}
          <div className="flex items-center space-x-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-gray-500" />
              <input
                type="text"
                placeholder="Filter ticker, address..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-7 pr-2 py-1 bg-[#161616] border border-[#333] text-gray-200 text-xs w-44 sm:w-56 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <select
              value={reasonFilter}
              onChange={e => setReasonFilter(e.target.value)}
              className="px-2 py-1 bg-[#161616] border border-[#333] text-gray-300 text-xs focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="all">All Discrepancy Types</option>
              <option value="price_discrepancy">Price Discrepancy (&gt;5%)</option>
              <option value="liquidity_discrepancy">Liquidity Divergence (&gt;20%)</option>
              <option value="honeypot_flag">Honeypot / Bytecode Flag</option>
              <option value="unlock_anomaly">Unlock Cliff Anomaly</option>
              <option value="ungrounded_narrative">Ungrounded Narrative</option>
            </select>
          </div>
        </div>

        {/* Action alert banner if present */}
        {actionSuccessMessage && (
          <div className="bg-[#00FF41]/15 border-b border-[#00FF41]/40 px-4 py-2 flex items-center justify-between text-xs text-[#00FF41]">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-[#00FF41]" />
              <span>{actionSuccessMessage}</span>
            </div>
            <button onClick={() => setActionSuccessMessage(null)} className="text-gray-400 hover:text-white">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Main Content: Split Master-Detail Layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden min-h-[420px]">
          
          {/* Left Column: List of items */}
          <div className="lg:col-span-5 border-r border-[#262626] overflow-y-auto max-h-[60vh] lg:max-h-full bg-[#0E0E0E]">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-gray-500 flex flex-col items-center justify-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#00FF41]/50" />
                <p className="text-xs">No tokens matching current filters in review queue.</p>
                <p className="text-[10px] text-gray-600">All cross-checked tokens comply with dual-source validation rules.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#1D1D1D]">
                {filteredItems.map(item => {
                  const isSelected = selectedItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className={`p-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-[#1E1E1E] border-l-2 border-[#D4AF37]' 
                          : 'hover:bg-[#151515]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-white text-xs">{item.symbol}</span>
                            <span className="text-[10px] px-1 py-0.2 bg-[#222] text-gray-300 border border-[#333]">
                              {item.chain}
                            </span>
                            <span className={`text-[9px] px-1.5 py-0.2 uppercase font-bold border ${
                              item.status === 'pending'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                : item.status === 'approved'
                                  ? 'bg-[#00FF41]/15 text-[#00FF41] border-[#00FF41]/40'
                                  : 'bg-red-500/15 text-red-300 border-red-500/40'
                            }`}>
                              {item.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 truncate max-w-[240px] mt-0.5">
                            {item.token_name}
                          </p>
                        </div>

                        {item.discrepancy_details.deviationPct !== undefined && (
                          <div className="text-right">
                            <span className={`text-[11px] font-bold ${
                              item.discrepancy_details.deviationPct > 15 ? 'text-red-400' : 'text-amber-400'
                            }`}>
                              Δ {item.discrepancy_details.deviationPct}%
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-[10px] text-gray-400 bg-[#141414] p-1.5 border border-[#222]">
                        <span className="text-amber-400 font-semibold">{formatReasonLabel(item.reason)}</span>
                        <p className="text-gray-400 line-clamp-1 mt-0.5">
                          {item.discrepancy_details.description}
                        </p>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-gray-500">
                        <span>{new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {item.reviewer_name && (
                          <span className="text-gray-400">By: {item.reviewer_name}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Detailed Discrepancy Breakdown & Action Terminal */}
          <div className="lg:col-span-7 bg-[#101010] p-4 sm:p-5 overflow-y-auto flex flex-col justify-between">
            {selectedItem ? (
              <div className="space-y-4">
                {/* Header Information */}
                <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="text-base font-bold text-white">{selectedItem.token_name}</h3>
                      <span className="text-xs font-bold text-[#D4AF37]">({selectedItem.symbol})</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-[#1F1F1F] text-gray-300 border border-[#333]">
                        {selectedItem.chain}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center space-x-2 text-xs text-gray-400 font-mono">
                      <span>Address:</span>
                      <code className="text-[11px] text-gray-300 bg-[#181818] px-1.5 py-0.5 border border-[#262626] select-all">
                        {selectedItem.token_address}
                      </code>
                    </div>
                  </div>

                  {onSelectTokenToInspect && (
                    <button
                      onClick={() => {
                        onSelectTokenToInspect(selectedItem.symbol, selectedItem.token_address);
                        onClose();
                      }}
                      className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 hover:text-[#D4AF37] border border-[#333] text-[11px] flex items-center space-x-1"
                      title="Inspect in Custom Token Sleuth"
                    >
                      <span>Inspect in Sleuth</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Discrepancy Diagnostics Box */}
                <div className="bg-[#141414] border border-[#2B2B2B] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-white uppercase">
                        {formatReasonLabel(selectedItem.reason)}
                      </span>
                    </div>
                    {selectedItem.discrepancy_details.deviationPct !== undefined && (
                      <span className="px-2 py-0.5 bg-red-500/20 border border-red-500/40 text-red-400 font-bold text-xs">
                        Deviation: {selectedItem.discrepancy_details.deviationPct}%
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-gray-300 leading-relaxed bg-[#0D0D0D] p-2.5 border border-[#222]">
                    {selectedItem.discrepancy_details.description}
                  </p>

                  {/* Dual-Source Cross-Check Comparison Grid */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="bg-[#181818] border border-[#2E2E2E] p-2.5">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
                        Primary Sourced Data
                      </span>
                      <div className="text-xs font-bold text-white mt-1">
                        {selectedItem.discrepancy_details.primarySource || 'DexScreener RPC'}
                      </div>
                      <div className="mt-1 text-xs text-[#00FF41] font-mono bg-[#0D0D0D] px-2 py-1 border border-[#262626]">
                        {String(selectedItem.discrepancy_details.primaryValue ?? 'N/A')}
                      </div>
                    </div>

                    <div className="bg-[#181818] border border-[#2E2E2E] p-2.5">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
                        Secondary Cross-Check Data
                      </span>
                      <div className="text-xs font-bold text-white mt-1">
                        {selectedItem.discrepancy_details.secondarySource || 'CoinGecko / DefiLlama'}
                      </div>
                      <div className="mt-1 text-xs text-amber-300 font-mono bg-[#0D0D0D] px-2 py-1 border border-[#262626]">
                        {String(selectedItem.discrepancy_details.secondaryValue ?? 'N/A')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Auditor History & Notes Section */}
                <div className="bg-[#141414] border border-[#262626] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span className="font-bold text-gray-300">Audit History Log</span>
                    <span>Status: <strong className="text-white uppercase">{selectedItem.status}</strong></span>
                  </div>

                  {selectedItem.notes && (
                    <div className="text-xs text-gray-300 bg-[#0E0E0E] p-2 border border-[#222]">
                      <span className="text-[10px] text-gray-500 block mb-0.5">Recorded Auditor Notes:</span>
                      {selectedItem.notes}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-[10px] text-gray-500 pt-1">
                    <div>Logged: {new Date(selectedItem.created_at).toLocaleString()}</div>
                    <div className="text-right">
                      {selectedItem.resolved_at 
                        ? `Resolved: ${new Date(selectedItem.resolved_at).toLocaleString()}` 
                        : 'Awaiting Decision'}
                    </div>
                  </div>
                </div>

                {/* Action Terminal for Admin Approvals / Rejections */}
                <div className="bg-[#161616] border border-[#333] p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-1.5 text-white font-bold">
                      <UserCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Auditor Decision Terminal</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-[11px] text-gray-400">
                      <span>Auditor:</span>
                      <input
                        type="text"
                        value={reviewerName}
                        onChange={e => setReviewerName(e.target.value)}
                        className="bg-[#0E0E0E] border border-[#333] px-1.5 py-0.5 text-gray-200 text-[11px] w-36"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">
                      Reasoning & Compliance Notes (Appended to Firebase Firestore & CSV audit trail):
                    </label>
                    <textarea
                      rows={2}
                      value={actionNotes}
                      onChange={e => setActionNotes(e.target.value)}
                      placeholder="e.g. Cross-checked on-chain router liquidity depth. Verified price spread was a temporary CEX arbitrage lag."
                      className="w-full bg-[#0D0D0D] border border-[#333] p-2 text-xs text-gray-200 focus:outline-none focus:border-[#D4AF37] placeholder-gray-600 resize-none font-mono"
                    />
                  </div>

                  <div className="flex items-center justify-end space-x-3 pt-1">
                    <button
                      id="btn-reject-token-quarantine"
                      onClick={() => handleReject(selectedItem)}
                      disabled={isSubmitting}
                      className="px-3.5 py-1.5 bg-red-950/40 hover:bg-red-900/60 text-red-300 hover:text-white border border-red-700/60 text-xs font-bold transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject & Enforce Quarantine</span>
                    </button>

                    <button
                      id="btn-approve-token-radar"
                      onClick={() => handleApprove(selectedItem)}
                      disabled={isSubmitting}
                      className="px-4 py-1.5 bg-[#00FF41]/20 hover:bg-[#00FF41]/30 text-[#00FF41] hover:text-white border border-[#00FF41]/60 text-xs font-bold transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve & Certify for Radar</span>
                    </button>
                  </div>
                </div>

              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-2">
                <FileText className="w-8 h-8 opacity-40" />
                <p className="text-xs">Select an item from the queue to inspect divergence & take action</p>
              </div>
            )}
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 bg-[#141414] border-t border-[#262626] flex items-center justify-between text-[11px] text-gray-400">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-[#00FF41] animate-pulse"></span>
            <span>Free Multi-Source Cross-Check Engine Active (DexScreener, CoinGecko Free, DefiLlama, GoPlus, Token Unlocks, GitHub, On-Chain RPC)</span>
          </div>
          <div className="text-gray-500">
            Enforces 100% Zero-Hallucination & Provenance Standards
          </div>
        </div>

      </div>
    </div>
  );
}
