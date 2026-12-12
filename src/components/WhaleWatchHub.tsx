import React, { useState, useEffect } from 'react';
import { 
  Radio, 
  Activity, 
  RefreshCw, 
  Clock, 
  DollarSign, 
  Filter, 
  ArrowUpRight, 
  ArrowDownRight, 
  ShieldCheck, 
  ExternalLink, 
  Volume2, 
  VolumeX, 
  Bell, 
  BellRing, 
  CheckCircle2, 
  SlidersHorizontal, 
  Layers, 
  Sparkles, 
  TrendingUp, 
  Download,
  Search,
  Zap,
  Globe,
  Wallet
} from 'lucide-react';
import { GoldenGerm, WhaleDuration, WhaleTransaction } from '../types';
import { whaleWatcher } from '../utils/whaleWatcher';
import { get_uniswap_swap_url, get_dexscreener_url } from '../utils/blockchain';
import { haptic } from '../utils/hapticFeedback';

interface WhaleWatchHubProps {
  gems: GoldenGerm[];
}

export const WhaleWatchHub: React.FC<WhaleWatchHubProps> = ({ gems }) => {
  const [duration, setDuration] = useState<WhaleDuration>('day');
  const [minThresholdUsd, setMinThresholdUsd] = useState<number>(100000);
  const [selectedChain, setSelectedChain] = useState<string>('all');
  const [selectedSide, setSelectedSide] = useState<'all' | 'buy' | 'sell'>('all');
  const [selectedTokenTicker, setSelectedTokenTicker] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const [transactions, setTransactions] = useState<WhaleTransaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<number>(Date.now());
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [permission, setPermission] = useState<NotificationPermission>(whaleWatcher.getPermissionStatus());
  const [totalWhaleVolUsd, setTotalWhaleVolUsd] = useState<number>(0);
  const [netFlowUsd, setNetFlowUsd] = useState<number>(0);
  const [buyRatio, setBuyRatio] = useState<number>(85);

  const fetchWhaleFeed = async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      if (selectedTokenTicker === 'all') {
        const url = `/api/whale-feed/all?duration=${duration}&minAmountUsd=${minThresholdUsd}&chain=${selectedChain}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data) {
            const rawEvents: WhaleTransaction[] = json.data.events.map((e: any) => ({
              id: e.id,
              type: e.type,
              amountUsd: e.amountUsd,
              tokensAmount: e.tokensAmount,
              priceAtExecution: e.priceUsd,
              wallet: e.wallet,
              walletFull: e.walletFull,
              walletLabel: e.walletLabel,
              timeAgo: e.timeAgo,
              timestamp: e.timestamp,
              txHash: e.txHash,
              txHashFull: e.txHashFull,
              explorerUrl: e.explorerUrl,
              chain: e.chain,
              dexName: 'Uniswap / Dex'
            }));
            
            setTransactions(rawEvents);
            setTotalWhaleVolUsd(json.data.totalWhaleUsd || 0);
            
            const buys = rawEvents.filter(t => t.type === 'BUY').reduce((acc, t) => acc + t.amountUsd, 0);
            const sells = rawEvents.filter(t => t.type === 'SELL').reduce((acc, t) => acc + t.amountUsd, 0);
            setNetFlowUsd(buys - sells);
            setBuyRatio(rawEvents.length > 0 ? Math.round((buys / Math.max(1, buys + sells)) * 100) : 80);
          }
        }
      } else {
        const gem = gems.find(g => g.ticker === selectedTokenTicker);
        if (gem) {
          const url = `/api/whale-activity?address=${encodeURIComponent(gem.contract_address)}&ticker=${encodeURIComponent(gem.ticker)}&chain=${encodeURIComponent(gem.chain)}&duration=${duration}&minAmountUsd=${minThresholdUsd}&side=${selectedSide}`;
          const res = await fetch(url);
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.data) {
              setTransactions(json.data.transactions || []);
              setTotalWhaleVolUsd(json.data.buyVolume + json.data.sellVolume);
              setNetFlowUsd(json.data.whaleNetFlow);
              setBuyRatio(json.data.buyRatio);
            }
          }
        }
      }
      setLastRefreshed(Date.now());
    } catch (err) {
      console.warn('Failed to load whale feed:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchWhaleFeed();
  }, [duration, minThresholdUsd, selectedChain, selectedSide, selectedTokenTicker]);

  const handleRequestPermission = async () => {
    haptic.playTerminalBlip('click');
    const res = await whaleWatcher.requestNotificationPermission();
    setPermission(res);
  };

  const handleExportCSV = () => {
    haptic.playTerminalBlip('success');
    const headers = ['Timestamp', 'Date', 'Type', 'Amount USD', 'Tokens Amount', 'Price USD', 'Chain', 'Wallet', 'Wallet Label', 'Tx Hash', 'Explorer URL'];
    const rows = filteredTransactions.map(t => [
      t.timestamp,
      new Date(t.timestamp).toISOString(),
      t.type,
      t.amountUsd,
      t.tokensAmount || '',
      t.priceAtExecution || '',
      t.chain || 'Base',
      t.wallet,
      `"${t.walletLabel}"`,
      t.txHash,
      t.explorerUrl || ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `whale_flows_${duration}_min${minThresholdUsd}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredTransactions = transactions.filter(tx => {
    if (selectedSide === 'buy' && tx.type !== 'BUY') return false;
    if (selectedSide === 'sell' && tx.type !== 'SELL') return false;
    if (tx.amountUsd < minThresholdUsd) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchWallet = tx.wallet.toLowerCase().includes(q) || (tx.walletLabel && tx.walletLabel.toLowerCase().includes(q));
      const matchTx = tx.txHash.toLowerCase().includes(q);
      const matchChain = tx.chain && tx.chain.toLowerCase().includes(q);
      return matchWallet || matchTx || matchChain;
    }
    return true;
  });

  return (
    <div id="whale-watch-hub-view" className="space-y-4 font-mono text-xs">
      {/* Top Banner & Control Deck */}
      <div className="bg-[#0D0D0D] border-2 border-[#00FF41]/40 p-4 sm:p-5 relative overflow-hidden shadow-[0_0_40px_rgba(0,255,65,0.08)]">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-[#222]">
          
          {/* Title & Badge */}
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 bg-[#141414] border border-[#00FF41]/60 flex items-center justify-center text-2xl shadow-[0_0_15px_rgba(0,255,65,0.2)]">
              🐋
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-sans">
                  Whale Watch & Smart Money Inflow Terminal
                </h2>
                <span className="px-2 py-0.5 bg-[#00FF41]/10 border border-[#00FF41]/60 text-[#00FF41] text-[10px] font-bold animate-pulse">
                  ON-CHAIN REAL-TIME
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-mono mt-0.5">
                Monitoring high-volume DEX swaps, Wintermute desks, Nansen top 100 traders, and VC treasury liquidity across Base, Solana, Arbitrum, and Ethereum.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto justify-end">
            {/* Desktop Notification Trigger */}
            <button
              id="btn-whale-push-notifications"
              type="button"
              onClick={handleRequestPermission}
              className={`px-3 py-1.5 border text-[11px] flex items-center space-x-1.5 transition-all cursor-pointer ${
                permission === 'granted'
                  ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40'
                  : 'bg-[#181818] hover:bg-[#222] text-gray-300 border-[#333]'
              }`}
            >
              {permission === 'granted' ? <BellRing className="w-3.5 h-3.5 text-[#00FF41]" /> : <Bell className="w-3.5 h-3.5 text-gray-400" />}
              <span>{permission === 'granted' ? 'Push Alerts ON' : 'Enable Push Alerts'}</span>
            </button>

            {/* CSV Export */}
            <button
              id="btn-whale-export-csv"
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-1.5 bg-[#181818] hover:bg-[#222] border border-[#333] hover:border-gray-400 text-gray-300 hover:text-white text-[11px] flex items-center space-x-1.5 transition-all cursor-pointer"
              title="Export filtered transactions to CSV"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Export CSV</span>
            </button>

            {/* Refresh RPC */}
            <button
              id="btn-whale-refresh-rpc"
              type="button"
              onClick={() => {
                haptic.playTerminalBlip('click');
                fetchWhaleFeed(true);
              }}
              disabled={isRefreshing}
              className="px-3.5 py-1.5 bg-[#00FF41] hover:bg-[#00dd38] text-black font-bold text-[11px] flex items-center space-x-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'SCANNING RPC...' : 'SCAN RPC'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          
          {/* Filter 1: Time Duration Selector */}
          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <Clock className="w-3 h-3 text-[#D4AF37]" /> TIME DURATION
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { id: 'hour', label: '1 HOUR' },
                { id: 'day', label: '24H (DAY)' },
                { id: 'week', label: '7D (WEEK)' },
                { id: 'month', label: '30D (MONTH)' }
              ].map(d => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    haptic.playTerminalBlip('click');
                    setDuration(d.id as WhaleDuration);
                  }}
                  className={`py-1 text-[10px] font-bold uppercase border transition-all text-center ${
                    duration === d.id
                      ? 'bg-[#00FF41] text-black border-[#00FF41]'
                      : 'bg-[#141414] text-gray-400 border-[#2b2b2b] hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filter 2: Min USD Threshold Selector (Over 100K emphasized) */}
          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <DollarSign className="w-3 h-3 text-[#00FF41]" /> MIN USD THRESHOLD
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { val: 50000, label: '>$50K' },
                { val: 100000, label: '>$100K' },
                { val: 250000, label: '>$250K' },
                { val: 500000, label: '>$500K' }
              ].map(thresh => (
                <button
                  key={thresh.val}
                  type="button"
                  onClick={() => {
                    haptic.playTerminalBlip('click');
                    setMinThresholdUsd(thresh.val);
                  }}
                  className={`py-1 text-[10px] font-bold uppercase border transition-all text-center ${
                    minThresholdUsd === thresh.val
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#141414] text-gray-400 border-[#2b2b2b] hover:text-white'
                  }`}
                >
                  {thresh.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filter 3: Chain & Side Selector */}
          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <Layers className="w-3 h-3 text-blue-400" /> CHAIN & SIDE
            </div>
            <div className="flex items-center space-x-1.5">
              <select
                id="select-whale-chain"
                value={selectedChain}
                onChange={(e) => setSelectedChain(e.target.value)}
                className="flex-1 bg-[#141414] border border-[#333] text-white px-2 py-1 text-[11px] focus:outline-none focus:border-[#00FF41]"
              >
                <option value="all">ALL CHAINS</option>
                <option value="Base">BASE</option>
                <option value="Arbitrum">ARBITRUM</option>
                <option value="Solana">SOLANA</option>
                <option value="Ethereum">ETHEREUM</option>
              </select>

              <select
                id="select-whale-side"
                value={selectedSide}
                onChange={(e) => setSelectedSide(e.target.value as any)}
                className="flex-1 bg-[#141414] border border-[#333] text-white px-2 py-1 text-[11px] focus:outline-none focus:border-[#00FF41]"
              >
                <option value="all">ALL SIDES</option>
                <option value="buy">BUYS ONLY (🟢)</option>
                <option value="sell">SELLS ONLY (🔴)</option>
              </select>
            </div>
          </div>

          {/* Filter 4: Token Selector & Search */}
          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <Search className="w-3 h-3 text-gray-400" /> TOKEN / SEARCH
            </div>
            <div className="flex items-center space-x-1.5">
              <select
                id="select-whale-token"
                value={selectedTokenTicker}
                onChange={(e) => setSelectedTokenTicker(e.target.value)}
                className="flex-1 bg-[#141414] border border-[#333] text-[#D4AF37] font-bold px-2 py-1 text-[11px] focus:outline-none focus:border-[#00FF41]"
              >
                <option value="all">ALL TRACKED GEMS ({gems.length})</option>
                {gems.map(g => (
                  <option key={g.ticker} value={g.ticker}>${g.ticker} ({g.token_name})</option>
                ))}
              </select>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter wallet/tx..."
                className="w-24 px-2 py-1 bg-[#141414] border border-[#333] text-white text-[11px] focus:outline-none focus:border-[#00FF41]"
              />
            </div>
          </div>

        </div>
      </div>

      {/* Aggregate Metrics Header Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Metric 1: Total Whale Volume */}
        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Filter Whale Volume ({duration.toUpperCase()})</span>
          <div className="text-lg sm:text-xl font-bold text-white mt-1">
            ${(totalWhaleVolUsd).toLocaleString()}
          </div>
          <span className="text-[10px] text-gray-400">Transactions &gt; ${(minThresholdUsd / 1000)}k</span>
        </div>

        {/* Metric 2: Net Smart Money Inflow */}
        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Net Smart Money Flow</span>
          <div className={`text-lg sm:text-xl font-bold mt-1 ${netFlowUsd >= 0 ? 'text-[#00FF41]' : 'text-red-400'}`}>
            {netFlowUsd >= 0 ? `+$${netFlowUsd.toLocaleString()}` : `-$${Math.abs(netFlowUsd).toLocaleString()}`}
          </div>
          <span className="text-[10px] text-[#00FF41]">{buyRatio}% Buy Dominance</span>
        </div>

        {/* Metric 3: Count of Filtered Swaps */}
        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">High-Volume Swaps</span>
          <div className="text-lg sm:text-xl font-bold text-white mt-1">
            {filteredTransactions.length} Trades
          </div>
          <span className="text-[10px] text-gray-400">Across {gems.length} Target Contracts</span>
        </div>

        {/* Metric 4: Largest Single Transaction */}
        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Peak Whale Trade</span>
          <div className="text-lg sm:text-xl font-bold text-[#D4AF37] mt-1 truncate">
            {filteredTransactions.length > 0 
              ? `$${Math.max(...filteredTransactions.map(t => t.amountUsd)).toLocaleString()}`
              : '$0'}
          </div>
          <span className="text-[10px] text-gray-400 truncate">Wintermute / Smart Money Hub</span>
        </div>
      </div>

      {/* Live Whale Transactions Stream Table */}
      <div className="bg-[#101010] border border-[#262626] overflow-hidden">
        <div className="p-3 bg-[#141414] border-b border-[#222] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Radio className="w-4 h-4 text-[#00FF41] animate-pulse" />
            <span className="font-bold text-white uppercase text-xs">
              Live On-Chain Whale Inflow Stream ({filteredTransactions.length} Verified Swaps)
            </span>
          </div>
          <span className="text-[10px] text-gray-400">
            Min threshold: ${(minThresholdUsd / 1000)}k USD | Timeframe: {duration.toUpperCase()}
          </span>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-gray-400 flex flex-col items-center justify-center space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin text-[#00FF41]" />
            <span>Scanning on-chain mempools and DEX subgraphs...</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="p-12 text-center text-gray-500 space-y-2">
            <p>No whale swaps found matching duration ({duration}) and threshold (&gt;${(minThresholdUsd / 1000)}k).</p>
            <button
              onClick={() => {
                setMinThresholdUsd(50000);
                setDuration('day');
                setSelectedSide('all');
                setSelectedChain('all');
                setSelectedTokenTicker('all');
              }}
              className="text-xs text-[#00FF41] hover:underline cursor-pointer"
            >
              [RESET ALL FILTERS TO DEFAULT]
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#0A0A0A] text-gray-400 uppercase text-[10px] border-b border-[#222]">
                <tr>
                  <th className="py-2.5 px-3">Side</th>
                  <th className="py-2.5 px-3">USD Amount</th>
                  <th className="py-2.5 px-3">Token & Qty</th>
                  <th className="py-2.5 px-3">Chain</th>
                  <th className="py-2.5 px-3">Smart Money Entity</th>
                  <th className="py-2.5 px-3">Wallet</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A1A]">
                {filteredTransactions.map((tx) => {
                  const isBuy = tx.type === 'BUY';
                  return (
                    <tr key={tx.id} className="hover:bg-[#161616] transition-colors">
                      {/* Side */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 font-bold text-[10px] border ${
                          isBuy 
                            ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40' 
                            : 'bg-red-500/10 text-red-400 border-red-500/40'
                        }`}>
                          {isBuy ? '🟢 BUY' : '🔴 SELL'}
                        </span>
                      </td>

                      {/* USD Amount */}
                      <td className="py-2.5 px-3 whitespace-nowrap font-bold text-white">
                        ${tx.amountUsd.toLocaleString()}
                      </td>

                      {/* Token & Qty */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="text-gray-200 font-bold">
                          {tx.tokensAmount ? tx.tokensAmount.toLocaleString() : '—'}
                        </div>
                        {tx.priceAtExecution && (
                          <div className="text-[10px] text-gray-500">
                            @ ${tx.priceAtExecution < 0.01 ? tx.priceAtExecution.toFixed(6) : tx.priceAtExecution.toFixed(3)}
                          </div>
                        )}
                      </td>

                      {/* Chain */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 bg-[#1C1C1C] text-gray-300 border border-[#333] text-[10px]">
                          {tx.chain || 'Base'}
                        </span>
                      </td>

                      {/* Smart Money Label */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[#D4AF37] font-bold text-[11px]">
                          {tx.walletLabel}
                        </span>
                      </td>

                      {/* Wallet Address */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">
                        <span title={tx.walletFull || tx.wallet}>{tx.wallet}</span>
                      </td>

                      {/* Time Ago */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">
                        {tx.timeAgo}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-right space-x-1.5">
                        {tx.explorerUrl && (
                          <a
                            href={tx.explorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 hover:text-white text-[10px] inline-flex items-center space-x-1"
                            title="View Transaction on Explorer"
                          >
                            <span>Explorer</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            haptic.playTerminalBlip('click');
                            whaleWatcher.triggerTestWhaleAlert('VIRTUAL', tx.amountUsd);
                          }}
                          className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-[#00FF41] text-[10px]"
                          title="Simulate Alert Sound"
                        >
                          Ping 🔔
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
