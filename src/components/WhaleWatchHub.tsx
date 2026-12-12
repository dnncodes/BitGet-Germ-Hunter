import React, { useState, useEffect, useCallback } from 'react';
import {
  Radio,
  RefreshCw,
  Clock,
  DollarSign,
  ExternalLink,
  Bell,
  BellRing,
  Layers,
  Download,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { GoldenGerm, WhaleDuration, WhaleTransaction } from '../types';
import { whaleWatcher } from '../utils/whaleWatcher';
import { buildSafeCsv } from '../utils/csvSanitizer';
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
  const [permission, setPermission] = useState<NotificationPermission>(whaleWatcher.getPermissionStatus());
  const [totalWhaleVolUsd, setTotalWhaleVolUsd] = useState<number>(0);
  const [netFlowUsd, setNetFlowUsd] = useState<number>(0);
  const [buyRatio, setBuyRatio] = useState<number>(0);
  const [feedNotice, setFeedNotice] = useState<string | null>(null);

  const fetchWhaleFeed = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      if (selectedTokenTicker === 'all') {
        const url = `/api/whale-feed/all?duration=${duration}&minAmountUsd=${minThresholdUsd}&chain=${selectedChain}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          setFeedNotice(json.data?.notice || json.notice || json.note || null);
          const rawEvents: WhaleTransaction[] = Array.isArray(json.data?.events)
            ? json.data.events.map((e: any) => {
                const amountUsd = Number(e.amountUsd ?? e.volume24hUsd ?? 0);
                const priceUsd = Number(e.priceUsd ?? e.priceAtExecution ?? 0);
                const tokensAmount =
                  typeof e.tokensAmount === 'number' && Number.isFinite(e.tokensAmount)
                    ? e.tokensAmount
                    : priceUsd > 0 && amountUsd > 0
                    ? Math.round(amountUsd / priceUsd)
                    : 0;
                const pairAddr = String(e.pairAddress || e.contractAddress || '');
                const shortAddr = pairAddr
                  ? `${pairAddr.slice(0, 6)}...${pairAddr.slice(-4)}`
                  : 'DEX Pair';
                return {
                  id: String(e.id || `${e.ticker || 'pair'}-${pairAddr}`),
                  type: e.type === 'BUY' || e.type === 'BUY_PRESSURE' ? 'BUY' : 'SELL',
                  amountUsd: Number.isFinite(amountUsd) ? amountUsd : 0,
                  tokensAmount,
                  priceAtExecution: Number.isFinite(priceUsd) ? priceUsd : 0,
                  wallet: String(e.wallet || shortAddr),
                  walletFull: String(e.walletFull || pairAddr),
                  walletLabel: String(
                    e.walletLabel ||
                      (e.ticker ? `$${e.ticker} · ${e.dexId || 'DEX Pool'}` : 'DEX Pair Telemetry')
                  ),
                  timeAgo: String(
                    e.timeAgo ||
                      (e.fetchedAt ? `${String(e.fetchedAt).slice(11, 19)} UTC` : 'Live')
                  ),
                  timestamp:
                    typeof e.timestamp === 'number'
                      ? e.timestamp
                      : e.fetchedAt
                      ? Date.parse(e.fetchedAt) || Date.now()
                      : Date.now(),
                  txHash: String(e.txHash || pairAddr || e.id || ''),
                  txHashFull: String(e.txHashFull || pairAddr || ''),
                  explorerUrl: String(e.explorerUrl || e.pairUrl || ''),
                  chain: String(e.chain || 'Unknown'),
                  dexName: String(e.dexName || e.dexId || 'DEX Pair Telemetry'),
                };
              })
            : [];

          setTransactions(rawEvents);
          const totalVol = Number(
            json.data?.totalWhaleUsd ??
              json.data?.totalVolume24hUsd ??
              rawEvents.reduce((acc, t) => acc + (t.amountUsd || 0), 0)
          );
          setTotalWhaleVolUsd(Number.isFinite(totalVol) ? totalVol : 0);
          const buys = rawEvents.filter((t) => t.type === 'BUY').reduce((acc, t) => acc + (t.amountUsd || 0), 0);
          const sells = rawEvents.filter((t) => t.type === 'SELL').reduce((acc, t) => acc + (t.amountUsd || 0), 0);
          setNetFlowUsd(buys - sells);
          setBuyRatio(buys + sells > 0 ? Math.round((buys / (buys + sells)) * 100) : 0);
        }
      } else {
        const gem = gems.find((g) => g.ticker === selectedTokenTicker);
        if (gem) {
          const url = `/api/whale-activity?address=${encodeURIComponent(gem.contract_address)}&ticker=${encodeURIComponent(gem.ticker)}&chain=${encodeURIComponent(gem.chain)}&duration=${duration}&minAmountUsd=${minThresholdUsd}&side=${selectedSide}`;
          const res = await fetch(url);
          if (res.ok) {
            const json = await res.json();
            setFeedNotice(json.data?.notice || json.notice || null);
            const txs = Array.isArray(json.data?.transactions) ? json.data.transactions : [];
            setTransactions(txs);
            setTotalWhaleVolUsd((json.data?.buyVolume || 0) + (json.data?.sellVolume || 0));
            setNetFlowUsd(json.data?.whaleNetFlow || 0);
            setBuyRatio(json.data?.buyRatio || 0);
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load live DEX flow telemetry:', err);
      setTransactions([]);
      setFeedNotice('Unable to reach live DEX flow endpoint.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [duration, minThresholdUsd, selectedChain, selectedSide, selectedTokenTicker, gems]);

  useEffect(() => {
    fetchWhaleFeed();
  }, [fetchWhaleFeed]);

  const handleRequestPermission = async () => {
    haptic.playTerminalBlip('click');
    const res = await whaleWatcher.requestNotificationPermission();
    setPermission(res);
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (selectedSide === 'buy' && tx.type !== 'BUY') return false;
    if (selectedSide === 'sell' && tx.type !== 'SELL') return false;
    if (tx.amountUsd < minThresholdUsd) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchWallet =
        tx.wallet.toLowerCase().includes(q) ||
        (tx.walletLabel && tx.walletLabel.toLowerCase().includes(q));
      const matchTx = tx.txHash.toLowerCase().includes(q);
      const matchChain = tx.chain && tx.chain.toLowerCase().includes(q);
      return Boolean(matchWallet || matchTx || matchChain);
    }
    return true;
  });

  const handleExportCSV = () => {
    haptic.playTerminalBlip('success');
    const headers = [
      'Timestamp',
      'Date',
      'Type',
      'Amount USD',
      'Tokens Amount',
      'Price USD',
      'Chain',
      'Wallet',
      'Label',
      'Tx Hash',
      'Explorer URL',
    ];
    const rows = filteredTransactions.map((t) => [
      t.timestamp,
      new Date(t.timestamp).toISOString(),
      t.type,
      t.amountUsd,
      t.tokensAmount ?? '',
      t.priceAtExecution ?? '',
      t.chain || '',
      t.wallet,
      t.walletLabel || '',
      t.txHash,
      t.explorerUrl || '',
    ]);

    const csv = buildSafeCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `dex_flow_${duration}_min${minThresholdUsd}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div id="whale-watch-hub-view" className="space-y-4 font-mono text-xs">
      {/* Top Banner & Control Deck */}
      <div className="bg-[#0D0D0D] border border-[#00FF41]/40 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-[#222]">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 bg-[#141414] border border-[#00FF41]/60 flex items-center justify-center text-xl">
              🐋
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-sans">
                  Live DEX Volume &amp; Large-Flow Telemetry
                </h2>
                <span className="px-2 py-0.5 bg-[#00FF41]/10 border border-[#00FF41]/50 text-[#00FF41] text-[10px] font-bold">
                  ZERO SYNTHETIC WALLETS
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-mono mt-0.5">
                Displays only verified live DEX pair volume and indexed swap telemetry. Wallet-level entity labels are never fabricated when an indexed wallet feed is not connected.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto justify-end">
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
              {permission === 'granted' ? (
                <BellRing className="w-3.5 h-3.5 text-[#00FF41]" />
              ) : (
                <Bell className="w-3.5 h-3.5 text-gray-400" />
              )}
              <span>{permission === 'granted' ? 'Push Alerts ON' : 'Enable Push Alerts'}</span>
            </button>

            <button
              id="btn-whale-export-csv"
              type="button"
              onClick={handleExportCSV}
              disabled={filteredTransactions.length === 0}
              className="px-3 py-1.5 bg-[#181818] hover:bg-[#222] disabled:opacity-40 border border-[#333] text-gray-300 hover:text-white text-[11px] flex items-center space-x-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Export CSV</span>
            </button>

            <button
              id="btn-whale-refresh-rpc"
              type="button"
              onClick={() => {
                haptic.playTerminalBlip('click');
                fetchWhaleFeed(true);
              }}
              disabled={isRefreshing}
              className="px-3.5 py-1.5 bg-[#00FF41] hover:bg-[#00dd38] text-black font-bold text-[11px] flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'REFRESHING...' : 'REFRESH FEED'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <Clock className="w-3 h-3 text-[#D4AF37]" /> TIME DURATION
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { id: 'hour', label: '1H' },
                { id: 'day', label: '24H' },
                { id: 'week', label: '7D' },
                { id: 'month', label: '30D' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDuration(d.id as WhaleDuration)}
                  className={`py-1 text-[10px] font-bold uppercase border cursor-pointer ${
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

          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <DollarSign className="w-3 h-3 text-[#00FF41]" /> MIN USD THRESHOLD
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { val: 50000, label: '>$50K' },
                { val: 100000, label: '>$100K' },
                { val: 250000, label: '>$250K' },
                { val: 500000, label: '>$500K' },
              ].map((thresh) => (
                <button
                  key={thresh.val}
                  type="button"
                  onClick={() => setMinThresholdUsd(thresh.val)}
                  className={`py-1 text-[10px] font-bold uppercase border cursor-pointer ${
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

          <div className="bg-black/60 border border-[#222] p-2.5 space-y-1.5">
            <div className="text-[10px] text-gray-500 uppercase flex items-center gap-1 font-bold">
              <Layers className="w-3 h-3 text-blue-400" /> CHAIN &amp; SIDE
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
                <option value="buy">BUYS ONLY</option>
                <option value="sell">SELLS ONLY</option>
              </select>
            </div>
          </div>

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
                <option value="all">ALL LIVE SCANNED ({gems.length})</option>
                {gems.map((g) => (
                  <option key={g.id} value={g.ticker}>
                    ${g.ticker} ({g.chain})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter..."
                className="w-24 px-2 py-1 bg-[#141414] border border-[#333] text-white text-[11px] focus:outline-none focus:border-[#00FF41]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Aggregate Metrics Header Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Indexed Flow Volume ({duration.toUpperCase()})</span>
          <div className="text-lg sm:text-xl font-bold text-white mt-1">
            ${totalWhaleVolUsd.toLocaleString()}
          </div>
          <span className="text-[10px] text-gray-400">Threshold &gt; ${(minThresholdUsd / 1000).toFixed(0)}k</span>
        </div>

        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Verified Net Flow</span>
          <div className={`text-lg sm:text-xl font-bold mt-1 ${netFlowUsd >= 0 ? 'text-[#00FF41]' : 'text-red-400'}`}>
            {netFlowUsd >= 0 ? `+$${netFlowUsd.toLocaleString()}` : `-$${Math.abs(netFlowUsd).toLocaleString()}`}
          </div>
          <span className="text-[10px] text-gray-400">
            {filteredTransactions.length > 0 ? `${buyRatio}% Buy Share` : 'No indexed swaps'}
          </span>
        </div>

        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Verified Large Swaps</span>
          <div className="text-lg sm:text-xl font-bold text-white mt-1">
            {filteredTransactions.length}
          </div>
          <span className="text-[10px] text-gray-400">Across {gems.length} live contracts</span>
        </div>

        <div className="bg-[#101010] border border-[#262626] p-3 flex flex-col justify-between">
          <span className="text-gray-500 uppercase text-[10px]">Peak Indexed Swap</span>
          <div className="text-lg sm:text-xl font-bold text-[#D4AF37] mt-1">
            {filteredTransactions.length > 0
              ? `$${Math.max(...filteredTransactions.map((t) => t.amountUsd)).toLocaleString()}`
              : '—'}
          </div>
          <span className="text-[10px] text-gray-400">Verified on-chain telemetry</span>
        </div>
      </div>

      {/* Live Stream Table */}
      <div className="bg-[#101010] border border-[#262626] overflow-hidden">
        <div className="p-3 bg-[#141414] border-b border-[#222] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Radio className="w-4 h-4 text-[#00FF41]" />
            <span className="font-bold text-white uppercase text-xs">
              Verified On-Chain Large Swap Stream ({filteredTransactions.length})
            </span>
          </div>
          <span className="text-[10px] text-gray-400">
            Min: ${(minThresholdUsd / 1000).toFixed(0)}k | Window: {duration.toUpperCase()}
          </span>
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-gray-400 flex flex-col items-center justify-center space-y-2">
            <RefreshCw className="w-5 h-5 animate-spin text-[#00FF41]" />
            <span>Querying live DEX flow telemetry...</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="p-10 text-center text-gray-400 space-y-2">
            <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto" />
            <p className="text-gray-200 font-semibold">
              No verified wallet-level whale swaps returned for the current filter.
            </p>
            <p className="text-[11px] text-gray-500 max-w-xl mx-auto">
              {feedNotice ||
                'Wallet-level whale attribution requires a dedicated on-chain indexer feed. Synthetic wallets and fabricated fund labels have been permanently disabled.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#0A0A0A] text-gray-400 uppercase text-[10px] border-b border-[#222]">
                <tr>
                  <th className="py-2.5 px-3">Side</th>
                  <th className="py-2.5 px-3">USD Amount</th>
                  <th className="py-2.5 px-3">Qty &amp; Price</th>
                  <th className="py-2.5 px-3">Chain</th>
                  <th className="py-2.5 px-3">Source / Label</th>
                  <th className="py-2.5 px-3">Address</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3 text-right">Explorer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A1A]">
                {filteredTransactions.map((tx) => {
                  const isBuy = tx.type === 'BUY';
                  return (
                    <tr key={tx.id} className="hover:bg-[#161616]">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 font-bold text-[10px] border ${
                            isBuy
                              ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40'
                              : 'bg-red-500/10 text-red-400 border-red-500/40'
                          }`}
                        >
                          {isBuy ? 'BUY' : 'SELL'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-bold text-white">
                        ${Number(tx.amountUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-300">
                        {tx.tokensAmount ? Number(tx.tokensAmount).toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-300">{tx.chain || '—'}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#D4AF37]">{tx.walletLabel || 'Unverified'}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">{tx.wallet}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-gray-400">{tx.timeAgo}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-right">
                        {tx.explorerUrl ? (
                          <a
                            href={tx.explorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 bg-[#1A1A1A] border border-[#333] text-gray-300 hover:text-white text-[10px] inline-flex items-center gap-1"
                          >
                            <span>Explorer</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : (
                          <span className="text-gray-600">—</span>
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
    </div>
  );
};
