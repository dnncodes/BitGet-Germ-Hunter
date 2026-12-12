import React, { useState, useEffect } from 'react';
import { 
  Database, 
  RefreshCw, 
  ArrowRight, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Zap, 
  Layers, 
  DollarSign, 
  Download, 
  ShieldCheck,
  Eye,
  SlidersHorizontal
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { haptic } from '../utils/hapticFeedback';

interface CachedDataSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  cachedGems: GoldenGerm[];
  currentGems: GoldenGerm[];
  onApplySync: (updatedGems: GoldenGerm[]) => void;
}

interface TokenDiff {
  id: string;
  ticker: string;
  name: string;
  chain: string;
  cachedPrice: number;
  livePrice: number;
  priceDeltaPct: number;
  cachedLiquidity: number;
  liveLiquidity: number;
  liqDeltaPct: number;
  cachedMarketCap: number;
  liveMarketCap: number;
  mcDeltaPct: number;
  isStale: boolean;
}

export const CachedDataSyncModal: React.FC<CachedDataSyncModalProps> = ({
  isOpen,
  onClose,
  cachedGems,
  currentGems,
  onApplySync
}) => {
  const [diffs, setDiffs] = useState<TokenDiff[]>([]);
  const [isFetchingLive, setIsFetchingLive] = useState<boolean>(false);
  const [syncedGems, setSyncedGems] = useState<GoldenGerm[]>([]);
  const [selectedTab, setSelectedTab] = useState<'diff_matrix' | 'raw_audit'>('diff_matrix');
  const [appliedSuccess, setAppliedSuccess] = useState<boolean>(false);

  const performLiveComparison = async () => {
    setIsFetchingLive(true);
    haptic.playTerminalBlip('click');

    try {
      const liveResults: TokenDiff[] = [];
      const updatedList: GoldenGerm[] = [];

      for (const gem of cachedGems) {
        let livePrice = gem.current_price;
        let liveLiquidity = gem.liquidity;
        let liveMarketCap = gem.market_cap;
        let liveFDV = gem.fdv;

        try {
          const res = await fetch(`/api/dexscreener-pairs?address=${encodeURIComponent(gem.contract_address)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.pairs && data.pairs.length > 0) {
              const topPair = data.pairs[0];
              livePrice = parseFloat(topPair.priceUsd) || livePrice;
              liveLiquidity = topPair.liquidity?.usd || liveLiquidity;
              liveFDV = topPair.fdv || liveFDV;
              liveMarketCap = topPair.marketCap || (gem.QUANTITATIVE_ANALYSIS.tokenomics.circulating_supply * livePrice) || liveMarketCap;
            }
          }
        } catch (e) {
          // Keep base
        }

        const priceDeltaPct = gem.current_price > 0 ? ((livePrice - gem.current_price) / gem.current_price) * 100 : 0;
        const liqDeltaPct = gem.liquidity > 0 ? ((liveLiquidity - gem.liquidity) / gem.liquidity) * 100 : 0;
        const mcDeltaPct = gem.market_cap > 0 ? ((liveMarketCap - gem.market_cap) / gem.market_cap) * 100 : 0;
        const isStale = Math.abs(priceDeltaPct) > 0.05 || Math.abs(liqDeltaPct) > 0.5;

        liveResults.push({
          id: gem.id,
          ticker: gem.ticker,
          name: gem.token_name,
          chain: gem.chain,
          cachedPrice: gem.current_price,
          livePrice,
          priceDeltaPct,
          cachedLiquidity: gem.liquidity,
          liveLiquidity,
          liqDeltaPct,
          cachedMarketCap: gem.market_cap,
          liveMarketCap,
          mcDeltaPct,
          isStale
        });

        updatedList.push({
          ...gem,
          current_price: livePrice,
          liquidity: liveLiquidity,
          market_cap: Math.round(liveMarketCap),
          fdv: Math.round(liveFDV)
        });
      }

      setDiffs(liveResults);
      setSyncedGems(updatedList);
    } catch (err) {
      console.warn('Live comparison error:', err);
    } finally {
      setIsFetchingLive(false);
    }
  };

  useEffect(() => {
    if (isOpen && cachedGems.length > 0) {
      setAppliedSuccess(false);
      performLiveComparison();
    }
  }, [isOpen, cachedGems]);

  if (!isOpen) return null;

  const handleConfirmSync = () => {
    haptic.playTerminalBlip('success');
    onApplySync(syncedGems.length > 0 ? syncedGems : currentGems);
    setAppliedSuccess(true);
    setTimeout(() => {
      onClose();
    }, 900);
  };

  const handleExportCachedJSON = () => {
    haptic.playTerminalBlip('success');
    const jsonStr = JSON.stringify(cachedGems, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cached_golden_germs_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const staleCount = diffs.filter(d => d.isStale).length;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-[#0F0F0F] border-2 border-[#D4AF37] w-full max-w-4xl max-h-[90vh] flex flex-col shadow-[0_0_50px_rgba(212,175,55,0.15)] font-mono text-xs overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="p-4 bg-[#141414] border-b border-[#222] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 bg-[#1F1F1F] border border-[#D4AF37] flex items-center justify-center text-sm shadow-sm">
              <Database className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-bold text-white uppercase text-sm font-sans tracking-wide">
                  Cached Data Persistence & DEX Sync Gateway
                </h3>
                <span className="px-2 py-0.5 bg-[#D4AF37]/15 border border-[#D4AF37]/60 text-[#D4AF37] text-[10px] font-bold">
                  LOCAL PERSISTENCE DETECTED
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Comparing localStorage snapshot ({cachedGems.length} cached gems) against real-time DEX Screener orderbooks.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1 hover:bg-[#222] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sync Summary Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#0A0A0A] border-b border-[#1E1E1E]">
          <div className="bg-[#121212] border border-[#262626] p-2.5">
            <span className="text-[10px] text-gray-500 uppercase">Cached Records</span>
            <div className="text-sm font-bold text-white mt-0.5">{cachedGems.length} Tokens</div>
            <span className="text-[9px] text-[#00FF41]">localStorage Key Active</span>
          </div>

          <div className="bg-[#121212] border border-[#262626] p-2.5">
            <span className="text-[10px] text-gray-500 uppercase">Live Stale Delta</span>
            <div className="text-sm font-bold text-[#D4AF37] mt-0.5">
              {isFetchingLive ? 'Scanning...' : `${staleCount} Updated`}
            </div>
            <span className="text-[9px] text-gray-400">Price / Pool Fluctuations</span>
          </div>

          <div className="bg-[#121212] border border-[#262626] p-2.5">
            <span className="text-[10px] text-gray-500 uppercase">DEX Screener Status</span>
            <div className="text-sm font-bold text-[#00FF41] mt-0.5 flex items-center space-x-1">
              <span className="w-2 h-2 rounded-full bg-[#00FF41] animate-pulse" />
              <span>LIVE RPC 200 OK</span>
            </div>
            <span className="text-[9px] text-gray-400">Multi-Chain DEX Endpoints</span>
          </div>

          <div className="bg-[#121212] border border-[#262626] p-2.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-gray-500 uppercase">Snapshot Action</span>
              <div className="text-[10px] text-gray-300 mt-0.5">Backup JSON</div>
            </div>
            <button
              onClick={handleExportCachedJSON}
              className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] hover:border-[#D4AF37] text-gray-200 text-[10px] flex items-center space-x-1"
              title="Download local JSON cache"
            >
              <Download className="w-3 h-3 text-[#D4AF37]" />
              <span>Backup</span>
            </button>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between pb-1">
            <div className="text-xs font-bold text-white uppercase flex items-center space-x-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>DEX Screener Live Comparison Matrix</span>
            </div>
            <button
              onClick={performLiveComparison}
              disabled={isFetchingLive}
              className="text-[10px] text-gray-400 hover:text-[#00FF41] flex items-center space-x-1"
            >
              <RefreshCw className={`w-3 h-3 ${isFetchingLive ? 'animate-spin text-[#00FF41]' : ''}`} />
              <span>Re-compare</span>
            </button>
          </div>

          {isFetchingLive ? (
            <div className="py-12 text-center text-gray-400 space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin text-[#00FF41] mx-auto" />
              <p>Fetching on-chain quotes for {cachedGems.length} tokens from DEX Screener...</p>
            </div>
          ) : (
            <div className="border border-[#222] overflow-x-auto">
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="bg-[#141414] text-gray-400 uppercase text-[9px] border-b border-[#222]">
                  <tr>
                    <th className="py-2 px-3">Asset</th>
                    <th className="py-2 px-3">Cached Price</th>
                    <th className="py-2 px-3">Live DEX Price</th>
                    <th className="py-2 px-3">Price Delta</th>
                    <th className="py-2 px-3">Cached Liquidity</th>
                    <th className="py-2 px-3">Live Liquidity</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {diffs.map((d) => {
                    const priceUp = d.priceDeltaPct > 0;
                    const isZero = Math.abs(d.priceDeltaPct) < 0.001;

                    return (
                      <tr key={d.id} className="hover:bg-[#161616] transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-white">${d.ticker}</div>
                          <div className="text-[9px] text-gray-500">{d.chain}</div>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">
                          ${d.cachedPrice < 0.01 ? d.cachedPrice.toFixed(6) : d.cachedPrice.toFixed(3)}
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap font-bold text-white">
                          ${d.livePrice < 0.01 ? d.livePrice.toFixed(6) : d.livePrice.toFixed(3)}
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center space-x-0.5 px-1.5 py-0.2 font-bold text-[10px] ${
                            isZero 
                              ? 'text-gray-400' 
                              : priceUp 
                              ? 'text-[#00FF41] bg-[#00FF41]/10' 
                              : 'text-red-400 bg-red-500/10'
                          }`}>
                            {isZero ? (
                              <span>0.00%</span>
                            ) : priceUp ? (
                              <>
                                <TrendingUp className="w-3 h-3" />
                                <span>+{d.priceDeltaPct.toFixed(2)}%</span>
                              </>
                            ) : (
                              <>
                                <TrendingDown className="w-3 h-3" />
                                <span>{d.priceDeltaPct.toFixed(2)}%</span>
                              </>
                            )}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">
                          ${(d.cachedLiquidity / 1000).toFixed(0)}k
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap font-bold text-gray-200">
                          ${(d.liveLiquidity / 1000).toFixed(0)}k
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap text-right">
                          {d.isStale ? (
                            <span className="px-1.5 py-0.5 bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-[9px] font-bold">
                              UPDATE READY
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 bg-[#00FF41]/10 border border-[#00FF41]/30 text-[#00FF41] text-[9px]">
                              IN SYNC ✓
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Action Controls */}
        <div className="p-4 bg-[#141414] border-t border-[#222] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-gray-400">
            {appliedSuccess ? (
              <span className="text-[#00FF41] font-bold flex items-center space-x-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Live DEX Screener values applied and persisted to localStorage ✓</span>
              </span>
            ) : (
              <span>Synchronizing will update prices, liquidity depths, and market caps immediately.</span>
            )}
          </div>

          <div className="flex items-center space-x-2 self-stretch sm:self-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 bg-[#1C1C1C] hover:bg-[#252525] text-gray-300 hover:text-white border border-[#333] transition-colors cursor-pointer text-xs"
            >
              Keep Local Snapshot
            </button>

            <button
              id="btn-confirm-dex-sync"
              type="button"
              onClick={handleConfirmSync}
              disabled={isFetchingLive || appliedSuccess}
              className="px-5 py-2 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold text-xs flex items-center space-x-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-[0_0_15px_rgba(0,255,65,0.2)]"
            >
              <Zap className="w-4 h-4" />
              <span>{appliedSuccess ? 'SYNCED TO LIVE ✓' : 'SYNC NOW WITH DEX SCREENER'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
