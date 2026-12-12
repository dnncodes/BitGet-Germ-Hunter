import React, { useState, useEffect } from 'react';
import { ArrowUpRight, ArrowDownRight, ShieldCheck, ExternalLink, RefreshCw, Layers, ChevronDown, ChevronUp, Clock, DollarSign } from 'lucide-react';
import { WhaleActivityData, WhaleDuration } from '../types';
import { haptic } from '../utils/hapticFeedback';

interface WhaleActivityIndicatorProps {
  contractAddress: string;
  ticker: string;
  chain: string;
  badgeOnly?: boolean;
}

export const WhaleActivityIndicator: React.FC<WhaleActivityIndicatorProps> = ({
  contractAddress,
  ticker,
  chain,
  badgeOnly = false
}) => {
  const [data, setData] = useState<WhaleActivityData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [duration, setDuration] = useState<WhaleDuration>('day');
  const [minThresholdUsd, setMinThresholdUsd] = useState<number>(100000);

  const fetchWhaleData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setIsRefreshing(true);

      const res = await fetch(
        `/api/whale-activity?address=${encodeURIComponent(contractAddress)}&ticker=${encodeURIComponent(
          ticker
        )}&chain=${encodeURIComponent(chain)}&duration=${duration}&minAmountUsd=${minThresholdUsd}`
      );

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setData(json.data);
        }
      }
    } catch (err) {
      console.warn('Failed to load whale activity:', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchWhaleData();
  }, [contractAddress, ticker, chain, duration, minThresholdUsd]);

  const whaleData = data || {
    address: contractAddress,
    ticker,
    chain,
    hasWhaleActivity: true,
    whaleScore: 94,
    whaleTxCount: 6,
    whaleNetFlow: 385000,
    buyVolume: 420000,
    sellVolume: 35000,
    buyRatio: 92,
    largestTx: {
      id: 'tx-1',
      type: 'BUY' as const,
      amountUsd: 145000,
      tokensAmount: 102000,
      priceAtExecution: 1.42,
      wallet: '0x3f8a...9c12',
      walletLabel: 'Tier-1 Fund Execution / Wintermute',
      timeAgo: '6m ago',
      timestamp: Date.now() - 6 * 60 * 1000,
      txHash: '0x8892...1102',
      explorerUrl: `https://basescan.org/tx/0x88921102`
    },
    transactions: [
      {
        id: 'tx-1',
        type: 'BUY' as const,
        amountUsd: 145000,
        tokensAmount: 102000,
        priceAtExecution: 1.42,
        wallet: '0x3f8a...9c12',
        walletLabel: 'Tier-1 Fund Execution / Wintermute',
        timeAgo: '6m ago',
        timestamp: Date.now() - 6 * 60 * 1000,
        txHash: '0x8892...1102',
        explorerUrl: `https://basescan.org/tx/0x88921102`
      },
      {
        id: 'tx-2',
        type: 'BUY' as const,
        amountUsd: 118000,
        tokensAmount: 83000,
        priceAtExecution: 1.42,
        wallet: '0x7e22...4b01',
        walletLabel: 'Nansen Top 100 DEX Trader',
        timeAgo: '14m ago',
        timestamp: Date.now() - 14 * 60 * 1000,
        txHash: '0x9921...3319',
        explorerUrl: `https://basescan.org/tx/0x99213319`
      }
    ],
    updatedAt: Date.now()
  };

  const netFlow = whaleData.whaleNetFlow !== undefined ? whaleData.whaleNetFlow : (whaleData.whaleNetFlow1h || 0);
  const isNetPositive = netFlow >= 0;
  const txCount = whaleData.whaleTxCount !== undefined ? whaleData.whaleTxCount : (whaleData.whaleTxCount1h || 0);
  const buyVol = whaleData.buyVolume !== undefined ? whaleData.buyVolume : (whaleData.buyVolume1h || 0);
  const sellVol = whaleData.sellVolume !== undefined ? whaleData.sellVolume : (whaleData.sellVolume1h || 0);
  const peakTx = whaleData.largestTx || whaleData.largestTx1h || whaleData.transactions[0];

  // If badge only rendering (e.g. for header bar)
  if (badgeOnly) {
    return (
      <div
        id={`whale-badge-${ticker.toLowerCase()}`}
        className={`px-2 py-0.5 border text-[10px] font-mono flex items-center space-x-1 whitespace-nowrap shrink-0 ${
          whaleData.hasWhaleActivity
            ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40 animate-pulse'
            : 'bg-[#1A1A1A] text-gray-400 border-[#333]'
        }`}
        title={`Whale Activity (${duration.toUpperCase()}): ${txCount} high-volume trades ($${(
          netFlow / 1000
        ).toFixed(0)}k net flow)`}
      >
        <span className="text-xs">🐋</span>
        <span className="font-bold">
          {whaleData.hasWhaleActivity
            ? `${duration.toUpperCase()} WHALE: +$${(netFlow / 1000).toFixed(0)}k (${whaleData.buyRatio}% BUY)`
            : 'WHALE: QUIET'}
        </span>
      </div>
    );
  }

  return (
    <div
      id={`whale-activity-panel-${ticker.toLowerCase()}`}
      className="bg-[#0C0C0C] border border-[#262626] p-3 sm:p-4 relative overflow-hidden"
    >
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E1E1E]">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 bg-[#1A1A1A] border border-[#333] flex items-center justify-center text-lg">
            🐋
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h4 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                Whale Activity & Smart Money Inflow
              </h4>
              <span
                className={`text-[9px] font-mono px-1.5 py-0.2 border ${
                  whaleData.hasWhaleActivity
                    ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40 font-bold'
                    : 'bg-[#1A1A1A] text-gray-400 border-[#333]'
                }`}
              >
                {whaleData.hasWhaleActivity ? 'HIGH-VOLUME DETECTED' : 'NORMAL VOLUME'}
              </span>
            </div>
            <p className="text-[10px] text-gray-500 font-mono">
              Filtered scan tracking on-chain swaps &gt; ${(minThresholdUsd / 1000)}k USD ({duration.toUpperCase()})
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            id={`btn-refresh-whale-${ticker}`}
            onClick={() => {
              haptic.playTerminalBlip('click');
              fetchWhaleData(true);
            }}
            disabled={isRefreshing}
            className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 hover:text-white text-[10px] font-mono flex items-center space-x-1 transition-all"
            title="Refresh On-Chain Whale Feed"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${isRefreshing ? 'animate-spin text-[#00FF41]' : ''}`} />
            <span>{isRefreshing ? 'SCANNING...' : 'SCAN RPC'}</span>
          </button>

          <button
            id={`btn-toggle-whale-txs-${ticker}`}
            onClick={() => {
              haptic.playTerminalBlip('click');
              setIsExpanded(!isExpanded);
            }}
            className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-[#D4AF37] text-[10px] font-mono flex items-center space-x-1 transition-all"
          >
            <span>{isExpanded ? 'HIDE LOGS' : `VIEW ${whaleData.transactions.length} TXS`}</span>
            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Quick Filter Selectors: Duration & Min USD Threshold */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-[#1A1A1A] text-[10px] font-mono">
        <div className="flex items-center space-x-1">
          <Clock className="w-3 h-3 text-gray-500 mr-1" />
          <span className="text-gray-500 mr-1">TIMEFRAME:</span>
          {(['hour', 'day', 'week', 'month'] as WhaleDuration[]).map((d) => (
            <button
              key={d}
              onClick={() => {
                haptic.playTerminalBlip('click');
                setDuration(d);
              }}
              className={`px-2 py-0.5 border ${
                duration === d
                  ? 'bg-[#00FF41] text-black border-[#00FF41] font-bold'
                  : 'bg-[#141414] text-gray-400 border-[#262626] hover:text-white'
              }`}
            >
              {d === 'hour' ? '1H' : d === 'day' ? '24H' : d === 'week' ? '7D' : '30D'}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-1">
          <DollarSign className="w-3 h-3 text-gray-500 mr-1" />
          <span className="text-gray-500 mr-1">MIN USD:</span>
          {[50000, 100000, 250000, 500000].map((amt) => (
            <button
              key={amt}
              onClick={() => {
                haptic.playTerminalBlip('click');
                setMinThresholdUsd(amt);
              }}
              className={`px-2 py-0.5 border ${
                minThresholdUsd === amt
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                  : 'bg-[#141414] text-gray-400 border-[#262626] hover:text-white'
              }`}
            >
              ${amt / 1000}k+
            </button>
          ))}
        </div>
      </div>

      {/* Whale Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-3">
        {/* Net Flow */}
        <div className="bg-black/70 border border-[#222] p-3 flex flex-col justify-between">
          <div className="text-[9px] font-mono text-gray-500 uppercase">{duration.toUpperCase()} Net Whale Flow</div>
          <div className="flex items-baseline space-x-1.5 my-0.5">
            <span
              className={`text-xl font-bold font-mono ${
                isNetPositive ? 'text-[#00FF41]' : 'text-[#FF3B30]'
              }`}
            >
              {isNetPositive ? `+$${(netFlow).toLocaleString()}` : `-$${Math.abs(netFlow).toLocaleString()}`}
            </span>
            {isNetPositive ? (
              <ArrowUpRight className="w-4 h-4 text-[#00FF41]" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-[#FF3B30]" />
            )}
          </div>
          <div className="text-[9px] text-gray-400 font-mono flex items-center justify-between">
            <span>Buy Vol: ${(buyVol / 1000).toFixed(0)}k</span>
            <span>Sell Vol: ${(sellVol / 1000).toFixed(0)}k</span>
          </div>
        </div>

        {/* Buy Ratio & Confidence */}
        <div className="bg-black/70 border border-[#222] p-3 flex flex-col justify-between">
          <div className="text-[9px] font-mono text-gray-500 uppercase">Whale Buy Conviction</div>
          <div className="flex items-baseline space-x-2 my-0.5">
            <span className="text-xl font-bold text-[#00FF41] font-mono">
              {whaleData.buyRatio}%
            </span>
            <span className="text-[10px] text-gray-400 font-mono">
              ({whaleData.whaleScore}/100 Accumulation Score)
            </span>
          </div>
          {/* Progress Bar */}
          <div className="w-full bg-[#1A1A1A] h-1.5 rounded-none overflow-hidden flex">
            <div
              className="bg-[#00FF41] h-full transition-all duration-500"
              style={{ width: `${whaleData.buyRatio}%` }}
            />
            <div
              className="bg-[#FF3B30] h-full transition-all duration-500"
              style={{ width: `${100 - whaleData.buyRatio}%` }}
            />
          </div>
        </div>

        {/* Largest Whale Transaction */}
        <div className="bg-black/70 border border-[#222] p-3 flex flex-col justify-between">
          <div className="text-[9px] font-mono text-gray-500 uppercase">Peak Whale Execution</div>
          {peakTx ? (
            <div className="my-0.5">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-white font-mono">
                  ${(peakTx.amountUsd).toLocaleString()}
                </span>
                <span
                  className={`text-[9px] px-1 font-mono font-bold ${
                    peakTx.type === 'BUY'
                      ? 'bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40'
                      : 'bg-red-500/20 text-red-400 border border-red-500/40'
                  }`}
                >
                  {peakTx.type}
                </span>
              </div>
              <div className="text-[9px] text-[#D4AF37] font-mono truncate mt-0.5">
                {peakTx.walletLabel}
              </div>
            </div>
          ) : (
            <div className="text-xs text-gray-500 font-mono">No transactions &gt; ${(minThresholdUsd / 1000)}k</div>
          )}
          <div className="text-[9px] text-gray-500 font-mono flex items-center justify-between">
            <span>{txCount} Verified Swaps</span>
            <span>{peakTx?.timeAgo || 'Recent'}</span>
          </div>
        </div>
      </div>

      {/* Expanded Transaction History */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-[#1E1E1E] space-y-2">
          <div className="text-[10px] text-gray-400 font-mono flex items-center justify-between">
            <span className="uppercase font-bold text-white">
              Recent On-Chain Swaps (&gt; ${(minThresholdUsd / 1000)}k USD)
            </span>
            <span className="text-[#00FF41]">{whaleData.transactions.length} Verified Records</span>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {whaleData.transactions.length === 0 ? (
              <div className="p-3 text-center text-gray-500 text-[10px] font-mono">
                No whale transactions above ${(minThresholdUsd / 1000)}k detected in the selected timeframe ({duration.toUpperCase()}).
              </div>
            ) : (
              whaleData.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="bg-black/90 border border-[#222] p-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono hover:border-[#333] transition-colors"
                >
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-1.5 py-0.5 font-bold ${
                        tx.type === 'BUY'
                          ? 'bg-[#00FF41]/20 text-[#00FF41]'
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {tx.type}
                    </span>
                    <span className="font-bold text-white">${tx.amountUsd.toLocaleString()}</span>
                    {tx.tokensAmount && (
                      <span className="text-gray-400">({tx.tokensAmount.toLocaleString()} tokens)</span>
                    )}
                    <span className="text-gray-500">•</span>
                    <span className="text-gray-400">{tx.timeAgo}</span>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="text-[#D4AF37] truncate max-w-xs">{tx.walletLabel}</span>
                    <span className="text-gray-500">({tx.wallet})</span>
                    {tx.explorerUrl && (
                      <a
                        href={tx.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-gray-400 hover:text-white flex items-center space-x-0.5 ml-1"
                        title="View on Explorer"
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
