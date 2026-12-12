import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, ExternalLink, AlertTriangle } from 'lucide-react';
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
  badgeOnly = false,
}) => {
  const [data, setData] = useState<WhaleActivityData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [duration] = useState<WhaleDuration>('day');
  const [minThresholdUsd] = useState<number>(100000);

  const fetchWhaleData = useCallback(
    async (silent = false) => {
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
          } else {
            setData(null);
          }
        }
      } catch {
        setData(null);
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [contractAddress, ticker, chain, duration, minThresholdUsd]
  );

  useEffect(() => {
    fetchWhaleData();
  }, [fetchWhaleData]);

  const txCount = data?.transactions?.length ?? 0;
  const netFlow = data?.whaleNetFlow ?? 0;

  if (badgeOnly) {
    return (
      <div
        id={`whale-badge-${ticker.toLowerCase()}`}
        className={`px-2 py-0.5 border text-[10px] font-mono flex items-center space-x-1 whitespace-nowrap shrink-0 ${
          data?.hasWhaleActivity && txCount > 0
            ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40'
            : 'bg-[#1A1A1A] text-gray-400 border-[#333]'
        }`}
      >
        <span className="font-bold">
          {loading
            ? 'FLOW: CHECKING'
            : data?.hasWhaleActivity && txCount > 0
            ? `FLOW: ${netFlow >= 0 ? '+' : '-'}$${Math.abs(netFlow / 1000).toFixed(0)}k`
            : 'WALLET FLOW: UNVERIFIED'}
        </span>
      </div>
    );
  }

  return (
    <div
      id={`whale-activity-panel-${ticker.toLowerCase()}`}
      className="bg-[#0C0C0C] border border-[#262626] p-3 sm:p-4 font-mono text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1E1E1E]">
        <div>
          <h4 className="text-xs font-bold text-white uppercase tracking-wider">
            On-Chain Wallet Flow Verification (${ticker})
          </h4>
          <p className="text-[10px] text-gray-500">
            Zero fabricated wallet attribution — displays only verified indexed swaps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            haptic.playTerminalBlip('click');
            fetchWhaleData(true);
          }}
          disabled={isRefreshing}
          className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 text-[10px] flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className={`w-2.5 h-2.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'CHECKING...' : 'REFRESH'}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-gray-500 text-[11px]">Checking live on-chain flow feed...</div>
      ) : !data || txCount === 0 ? (
        <div className="py-4 text-center text-gray-400 text-[11px] space-y-1">
          <AlertTriangle className="w-4 h-4 text-amber-400 mx-auto" />
          <p>Wallet-level whale attribution: Unverified / Not in feed.</p>
          <p className="text-[10px] text-gray-500">
            Configure an indexed wallet analytics feed to stream labeled large-holder swaps for {contractAddress.slice(0, 10)}...
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {data.transactions.map((tx) => (
            <div
              key={tx.id}
              className="bg-black border border-[#222] p-2 flex flex-wrap items-center justify-between gap-2 text-[10px]"
            >
              <div className="flex items-center gap-2">
                <span className={tx.type === 'BUY' ? 'text-[#00FF41] font-bold' : 'text-red-400 font-bold'}>
                  {tx.type}
                </span>
                <span className="text-white font-bold">${tx.amountUsd.toLocaleString()}</span>
                <span className="text-gray-400">{tx.timeAgo}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#D4AF37]">{tx.walletLabel || 'Indexed Wallet'}</span>
                {tx.explorerUrl && (
                  <a
                    href={tx.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-gray-400 hover:text-white"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
