import React, { useState } from 'react';
import { ShieldAlert, TrendingDown, ArrowDownRight, Radio, RefreshCw, CheckCircle2, Play, Pause } from 'lucide-react';
import { usePriceFeedWithTrailingStop } from '../hooks/usePriceFeedWithTrailingStop';
import { useExchangeVault } from '../utils/vault';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';

interface TrailingStopMonitorProps {
  symbol?: string;
  entryPrice?: number;
  onExitTriggered?: (symbol: string, exitPrice: number) => void;
}

export const TrailingStopMonitor: React.FC<TrailingStopMonitorProps> = ({
  symbol = 'ORDIUSDT',
  entryPrice = 18.50,
  onExitTriggered
}) => {
  const [activeSymbol, setActiveSymbol] = useState(symbol);
  const [activeEntry, setActiveEntry] = useState(entryPrice);
  const [trailingPct, setTrailingPct] = useState(12); // 12% trailing stop
  const [isArmed, setIsArmed] = useState(true);
  const [exitNotice, setExitNotice] = useState<string | null>(null);

  const { getCredentials } = useExchangeVault();
  const creds = getCredentials();

  const { currentPrice, shouldExit, peakPrice, drawdownPct } = usePriceFeedWithTrailingStop(
    creds,
    activeSymbol,
    activeEntry,
    trailingPct,
    3000 // 3s polling
  );

  // When shouldExit triggers and armed
  React.useEffect(() => {
    if (shouldExit && isArmed && !exitNotice) {
      const exitPrice = currentPrice || activeEntry * (1 - trailingPct / 100);
      setExitNotice(`TRAILING STOP EXECUTED: Peak was $${peakPrice.toFixed(4)}, drawdown reached ${drawdownPct.toFixed(2)}% (limit ${trailingPct}%). Market exit triggered @ $${exitPrice.toFixed(4)}.`);
      haptic.playTerminalBlip('fail');
      if (onExitTriggered) {
        onExitTriggered(activeSymbol, exitPrice);
      }
    }
  }, [shouldExit, isArmed, exitNotice, currentPrice, activeEntry, trailingPct, peakPrice, drawdownPct, activeSymbol, onExitTriggered]);

  const trailingFloor = peakPrice * (1 - trailingPct / 100);

  return (
    <div className="bg-black border border-[#333] p-3.5 space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between border-b border-[#222] pb-2">
        <div className="flex items-center space-x-2">
          <Radio className={`w-4 h-4 ${isArmed ? 'text-[#00FF41] animate-pulse' : 'text-gray-500'}`} />
          <span className="font-bold text-white uppercase tracking-wider text-[11px]">
            Live Trailing Stop Execution Engine
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => {
              setIsArmed(!isArmed);
              haptic.playTerminalBlip('click');
            }}
            className={`px-2.5 py-1 text-[10px] font-bold border transition-colors flex items-center space-x-1 ${
              isArmed
                ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/50 hover:bg-[#00FF41]/30'
                : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
            }`}
          >
            {isArmed ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{isArmed ? 'ARMED' : 'STANDBY'}</span>
          </button>
        </div>
      </div>

      {exitNotice && (
        <div className="p-2.5 bg-red-950/60 border border-red-500 text-red-300 text-xs flex items-start space-x-2 animate-pulse">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold uppercase">Automated Exit Signal:</span>
            <p>{exitNotice}</p>
            <button
              type="button"
              onClick={() => setExitNotice(null)}
              className="text-[10px] text-red-200 underline hover:text-white"
            >
              Reset Exit Alarm
            </button>
          </div>
        </div>
      )}

      {/* Grid Status */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Tracking Pair</span>
          <span className="text-white font-bold">{activeSymbol}</span>
          <span className="text-[9px] text-gray-400 block">Entry: ${activeEntry.toFixed(4)}</span>
        </div>

        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Peak High</span>
          <span className="text-[#00FF41] font-bold">${peakPrice.toFixed(4)}</span>
          <span className="text-[9px] text-[#00FF41]/80 block">
            {(((peakPrice - activeEntry) / activeEntry) * 100).toFixed(1)}% Peak Gain
          </span>
        </div>

        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Live Feed</span>
          <span className="text-[#D4AF37] font-bold">
            {currentPrice ? `$${currentPrice.toFixed(4)}` : 'Polling...'}
          </span>
          <span className="text-[9px] text-gray-400 block">Bitget V2 REST</span>
        </div>

        <div className="p-2 bg-[#121212] border border-[#222]">
          <span className="text-[9px] text-gray-500 block uppercase">Current Drawdown</span>
          <span className={`font-bold ${drawdownPct >= trailingPct ? 'text-red-400' : 'text-amber-400'}`}>
            {drawdownPct.toFixed(2)}%
          </span>
          <span className="text-[9px] text-gray-500 block">Limit: {trailingPct}%</span>
        </div>
      </div>

      {/* Trailing Stop Visual Bar */}
      <div className="p-2 bg-[#111] border border-[#222] space-y-1.5">
        <div className="flex justify-between text-[10px] text-gray-400">
          <span>Exit Floor: <strong className="text-red-400">${trailingFloor.toFixed(4)}</strong></span>
          <span>Trailing Offset: <strong className="text-white">-{trailingPct}% from ATH</strong></span>
          <span>Peak: <strong className="text-[#00FF41]">${peakPrice.toFixed(4)}</strong></span>
        </div>
        <div className="w-full bg-[#222] h-1.5 rounded-none overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              drawdownPct >= trailingPct ? 'bg-red-500' : 'bg-[#00FF41]'
            }`}
            style={{ width: `${Math.min(100, Math.max(5, 100 - (drawdownPct / trailingPct) * 100))}%` }}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-gray-400">
        <div className="flex items-center space-x-1.5">
          <span>Trailing Gap:</span>
          {[8, 12, 15, 20].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => setTrailingPct(pct)}
              className={`px-2 py-0.5 border font-bold ${
                trailingPct === pct
                  ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]'
                  : 'bg-black text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>

        <span className="text-gray-500">Auto-ratchets upward with new highs; triggers market stop on drawdown.</span>
      </div>
    </div>
  );
};
