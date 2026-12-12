import React, { useState, useEffect } from 'react';
import { ShieldAlert, Radio, Play, Pause, AlertTriangle } from 'lucide-react';
import { usePriceFeedWithTrailingStop } from '../hooks/usePriceFeedWithTrailingStop';
import { useExchangeVault } from '../utils/vault';
import { haptic } from '../utils/hapticFeedback';

interface TrailingStopMonitorProps {
  symbol?: string;
  entryPrice?: number;
  onExitTriggered?: (symbol: string, exitPrice: number) => void;
}

export const TrailingStopMonitor: React.FC<TrailingStopMonitorProps> = ({
  symbol = '',
  entryPrice = 0,
  onExitTriggered,
}) => {
  const [trailingPct, setTrailingPct] = useState(12);
  const [isArmed, setIsArmed] = useState(false);
  const [exitNotice, setExitNotice] = useState<string | null>(null);

  const { getCredentials } = useExchangeVault();
  const creds = getCredentials();

  const hasActivePosition = Boolean(symbol && entryPrice > 0);

  const { currentPrice, shouldExit, peakPrice, drawdownPct } = usePriceFeedWithTrailingStop(
    creds,
    hasActivePosition ? symbol : '',
    hasActivePosition ? entryPrice : 0,
    trailingPct,
    3000
  );

  useEffect(() => {
    if (hasActivePosition && shouldExit && isArmed && !exitNotice) {
      const exitPrice = currentPrice || entryPrice * (1 - trailingPct / 100);
      setExitNotice(
        `TRAILING STOP SIGNAL: Peak $${peakPrice.toFixed(6)}, drawdown ${drawdownPct.toFixed(2)}% (limit ${trailingPct}%). Exit alert @ $${exitPrice.toFixed(6)}.`
      );
      haptic.playTerminalBlip('fail');
      if (onExitTriggered) {
        onExitTriggered(symbol, exitPrice);
      }
    }
  }, [
    hasActivePosition,
    shouldExit,
    isArmed,
    exitNotice,
    currentPrice,
    entryPrice,
    trailingPct,
    peakPrice,
    drawdownPct,
    symbol,
    onExitTriggered,
  ]);

  if (!hasActivePosition) {
    return (
      <div className="bg-black border border-[#333] p-4 font-mono text-xs text-gray-400 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <div className="text-white font-bold uppercase text-[11px]">
              Live Trailing Stop Engine — Standby
            </div>
            <div className="text-[10px] text-gray-500">
              No active Bitget Spot order loaded. Execute or sync an open spot position to arm live trailing stops.
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 border border-[#333] text-[10px] text-gray-500 uppercase">IDLE</span>
      </div>
    );
  }

  const trailingFloor = peakPrice * (1 - trailingPct / 100);

  return (
    <div className="bg-black border border-[#333] p-3.5 space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between border-b border-[#222] pb-2">
        <div className="flex items-center space-x-2">
          <Radio className={`w-4 h-4 ${isArmed ? 'text-[#00FF41] animate-pulse' : 'text-gray-500'}`} />
          <span className="font-bold text-white uppercase tracking-wider text-[11px]">
            Live Trailing Stop Execution Engine ({symbol})
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsArmed(!isArmed);
            haptic.playTerminalBlip('click');
          }}
          className={`px-2.5 py-1 text-[10px] font-bold border flex items-center space-x-1 cursor-pointer ${
            isArmed
              ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/50'
              : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
          }`}
        >
          {isArmed ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          <span>{isArmed ? 'ARMED' : 'STANDBY'}</span>
        </button>
      </div>

      {exitNotice && (
        <div className="p-2.5 bg-red-950/60 border border-red-500 text-red-300 text-xs flex items-start space-x-2">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold uppercase">Exit Triggered:</span>
            <p>{exitNotice}</p>
            <button type="button" onClick={() => setExitNotice(null)} className="text-[10px] underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Pair</span>
          <span className="text-white font-bold">{symbol}</span>
          <span className="text-[9px] text-gray-400 block">Entry: ${entryPrice.toFixed(6)}</span>
        </div>
        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Peak High</span>
          <span className="text-[#00FF41] font-bold">${peakPrice.toFixed(6)}</span>
        </div>
        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Live Feed</span>
          <span className="text-[#D4AF37] font-bold">
            {currentPrice ? `$${currentPrice.toFixed(6)}` : 'Polling...'}
          </span>
        </div>
        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Drawdown / Floor</span>
          <span className={`font-bold ${drawdownPct >= trailingPct ? 'text-red-400' : 'text-amber-400'}`}>
            {drawdownPct.toFixed(2)}% (${trailingFloor.toFixed(6)})
          </span>
        </div>
      </div>

      <div className="flex items-center space-x-1.5 text-[10px] text-gray-400">
        <span>Trailing Gap:</span>
        {[8, 12, 15, 20].map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => setTrailingPct(pct)}
            className={`px-2 py-0.5 border font-bold cursor-pointer ${
              trailingPct === pct
                ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]'
                : 'bg-black text-gray-400 border-[#333]'
            }`}
          >
            {pct}%
          </button>
        ))}
      </div>
    </div>
  );
};
