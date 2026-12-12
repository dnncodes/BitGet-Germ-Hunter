import React, { useState, useEffect, useRef } from 'react';
import { 
  Terminal, 
  Zap, 
  Play, 
  Check, 
  ShieldCheck, 
  Sliders, 
  Radio,
  Cpu,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { BitgetExecutionLog } from '../types/bitget';
import { bitgetService } from '../utils/bitgetService';

interface TypewriterExecutionLogProps {
  logs: BitgetExecutionLog[];
  maxVisibleLogs?: number;
  autoScroll?: boolean;
}

// Single typewriter row component for individual log messages
export const TypewriterLogRow: React.FC<{
  log: BitgetExecutionLog;
  isLatest: boolean;
  speedMs?: number;
  skipAnimation?: boolean;
}> = ({ log, isLatest, speedMs = 16, skipAnimation = false }) => {
  const [displayedLength, setDisplayedLength] = useState<number>(
    skipAnimation || !isLatest ? log.message.length : 0
  );
  const [isTyping, setIsTyping] = useState<boolean>(!skipAnimation && isLatest);

  useEffect(() => {
    if (skipAnimation || !isLatest) {
      setDisplayedLength(log.message.length);
      setIsTyping(false);
      return;
    }

    setDisplayedLength(0);
    setIsTyping(true);

    let currentIndex = 0;
    const interval = setInterval(() => {
      currentIndex += 1;
      setDisplayedLength(currentIndex);

      if (currentIndex >= log.message.length) {
        clearInterval(interval);
        setIsTyping(false);
      }
    }, speedMs);

    return () => clearInterval(interval);
  }, [log.id, log.message, isLatest, skipAnimation, speedMs]);

  const levelColor = () => {
    switch (log.level) {
      case 'security':
        return 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10';
      case 'success':
        return 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10';
      case 'warning':
        return 'text-yellow-400 border-yellow-500/40 bg-yellow-400/10';
      case 'error':
        return 'text-red-400 border-red-500/40 bg-red-400/10';
      default:
        return 'text-blue-400 border-blue-500/40 bg-blue-400/10';
    }
  };

  const visibleText = log.message.slice(0, displayedLength);

  return (
    <div className={`text-[11px] leading-relaxed flex items-start space-x-2 py-1 border-b border-[#161616] font-mono transition-colors ${
      isLatest ? 'bg-[#00FF41]/5' : ''
    }`}>
      {/* Timestamp */}
      <span className="text-gray-500 shrink-0 text-[10px] select-none pt-0.5">
        [{new Date(log.timestamp).toLocaleTimeString()}]
      </span>

      {/* Severity Badge */}
      <span className={`shrink-0 px-1 py-0.2 border text-[9px] font-bold uppercase select-none ${levelColor()}`}>
        {log.level}
      </span>

      {/* Symbol Tag if present */}
      {log.symbol && (
        <span className="shrink-0 px-1 py-0.2 bg-[#1A1A1A] text-[#D4AF37] border border-[#333] text-[9px] font-bold select-none">
          ${log.symbol}
        </span>
      )}

      {/* Message with Typewriter Text */}
      <span className="text-gray-200 flex-1 font-mono break-all sm:break-normal">
        {visibleText}
        {isTyping && (
          <span className="inline-block w-2 h-3.5 bg-[#00FF41] ml-0.5 animate-pulse align-middle" />
        )}
      </span>

      {/* HMAC Hash stamp */}
      {log.hmacSignatureTruncated && (
        <span className="text-[9px] text-gray-500 shrink-0 select-none font-mono hidden md:inline">
          {log.hmacSignatureTruncated}
        </span>
      )}
    </div>
  );
};

export const TypewriterExecutionLogStream: React.FC<TypewriterExecutionLogProps> = ({
  logs,
  maxVisibleLogs = 50,
  autoScroll = true
}) => {
  const [speedMode, setSpeedMode] = useState<'fast' | 'standard' | 'instant'>('fast');
  const [isSimulating, setIsSimulating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new logs are added
  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [logs.length, autoScroll]);

  const speedMs = speedMode === 'fast' ? 10 : speedMode === 'standard' ? 22 : 0;
  const skipAnimation = speedMode === 'instant';

  // Interactive Live Sniper Stream Simulator
  const handleSimulateTradeExecution = () => {
    if (isSimulating) return;
    setIsSimulating(true);

    const gems = [
      { ticker: 'VIRTUAL', price: 1.42, chain: 'Base', score: 96 },
      { ticker: 'DEGEN', price: 0.0084, chain: 'Base', score: 92 },
      { ticker: 'PRIME', price: 8.20, chain: 'Ethereum', score: 94 },
      { ticker: 'AERO', price: 1.18, chain: 'Base', score: 91 }
    ];
    const target = gems[Math.floor(Math.random() * gems.length)];
    const nonce = `HMAC_ORD_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    // Step 1: Pre-Execution Nonce & Clock Sync
    bitgetService.addLog({
      level: 'security',
      message: `[BITGET ANTI-REPLAY] Nonce generated: ISO_TIMESTAMP_${Date.now()} | Clock drift: 8ms (< 5000ms limit). Principles enforced: READ + TRADE ONLY.`,
      hmacSignatureTruncated: 'NONCE_SYNC_OK'
    });

    // Step 2: Oracle Slippage & Anti-Sandwich Guard
    setTimeout(() => {
      bitgetService.addLog({
        level: 'info',
        message: `[ORACLE CHECK] $${target.ticker} on-chain DEX price verified against Bitget Spot ($${target.price}). Slippage deviation: +0.24% (< 1.5% guard).`,
        symbol: `${target.ticker}USDT`
      });
    }, 600);

    // Step 3: Order Execution & Bracket Arming
    setTimeout(() => {
      const sl = Number((target.price * 0.85).toFixed(target.price < 0.01 ? 6 : 2));
      const tp1 = Number((target.price * 2.0).toFixed(target.price < 0.01 ? 6 : 2));
      const tp2 = Number((target.price * 5.0).toFixed(target.price < 0.01 ? 6 : 2));
      const size = Math.round(500 / target.price);

      bitgetService.addLog({
        level: 'success',
        message: `[BITGET SPOT SNIPE] EXECUTED: BUY ${size.toLocaleString()} $${target.ticker} @ $${target.price} ($500.00 USDT). Auto-Brackets Attached: SL @ $${sl} (-15%) | TP1 @ $${tp1} (+100%) | TP2 @ $${tp2} (+400%).`,
        symbol: `${target.ticker}USDT`,
        hmacSignatureTruncated: nonce
      });
      setIsSimulating(false);
    }, 1300);
  };

  return (
    <div className="bg-[#101010] border border-[#333] space-y-3 font-mono text-xs shadow-xl">
      {/* Stream Control Bar */}
      <div className="flex flex-wrap items-center justify-between p-3 border-b border-[#222] bg-[#141414] gap-2">
        <div className="flex items-center space-x-2">
          <Terminal className="w-4 h-4 text-[#00FF41]" />
          <span className="font-bold text-white uppercase text-xs tracking-wider flex items-center gap-1.5">
            Institutional Bitget Execution Stream
            <span className="w-2 h-2 rounded-full bg-[#00FF41] animate-ping ml-1" />
          </span>
          <span className="text-[10px] text-gray-500 hidden sm:inline">
            ({logs.length} events logged)
          </span>
        </div>

        {/* Speed Controls & Live Trigger */}
        <div className="flex items-center space-x-2">
          {/* Speed Toggle */}
          <div className="flex items-center bg-black border border-[#333] p-0.5 text-[10px]">
            <button
              type="button"
              id="btn-log-speed-fast"
              onClick={() => setSpeedMode('fast')}
              className={`px-2 py-0.5 transition-colors ${
                speedMode === 'fast' ? 'bg-[#00FF41] text-black font-bold' : 'text-gray-400 hover:text-white'
              }`}
              title="Fast typewriter speed (10ms/char)"
            >
              FAST (10ms)
            </button>
            <button
              type="button"
              id="btn-log-speed-standard"
              onClick={() => setSpeedMode('standard')}
              className={`px-2 py-0.5 transition-colors ${
                speedMode === 'standard' ? 'bg-[#00FF41] text-black font-bold' : 'text-gray-400 hover:text-white'
              }`}
              title="Standard typewriter speed (22ms/char)"
            >
              NORMAL
            </button>
            <button
              type="button"
              id="btn-log-speed-instant"
              onClick={() => setSpeedMode('instant')}
              className={`px-2 py-0.5 transition-colors ${
                speedMode === 'instant' ? 'bg-[#00FF41] text-black font-bold' : 'text-gray-400 hover:text-white'
              }`}
              title="Disable typewriter animation"
            >
              INSTANT
            </button>
          </div>

          {/* Simulate Live Snipe Stream Button */}
          <button
            type="button"
            id="btn-simulate-live-snipe-stream"
            onClick={handleSimulateTradeExecution}
            disabled={isSimulating}
            className="px-2.5 py-1 bg-[#00FF41]/20 hover:bg-[#00FF41]/30 text-[#00FF41] border border-[#00FF41]/60 text-[10px] font-bold flex items-center space-x-1 transition-all disabled:opacity-50"
            title="Simulate live multi-step trade execution with typewriter telemetry"
          >
            <Zap className={`w-3 h-3 fill-[#00FF41] ${isSimulating ? 'animate-bounce' : ''}`} />
            <span>{isSimulating ? 'TRANSMITTING...' : 'TEST LIVE TELEMETRY'}</span>
          </button>
        </div>
      </div>

      {/* Real-time Terminal Log Console */}
      <div 
        ref={containerRef}
        className="p-3 max-h-[380px] overflow-y-auto space-y-0.5 bg-black border-t border-b border-[#1A1A1A] select-text scroll-smooth"
      >
        {logs.length === 0 ? (
          <div className="p-6 text-center text-gray-500 text-xs">
            <Radio className="w-5 h-5 mx-auto text-gray-600 mb-1 animate-pulse" />
            <span>Listening for Bitget Spot telemetry events and order executions...</span>
          </div>
        ) : (
          logs.slice(0, maxVisibleLogs).map((log, index) => (
            <TypewriterLogRow
              key={log.id}
              log={log}
              isLatest={index === 0}
              speedMs={speedMs}
              skipAnimation={skipAnimation || index > 0}
            />
          ))
        )}
      </div>

      {/* Terminal Footer Telemetry */}
      <div className="p-2.5 bg-[#0C0C0C] flex flex-wrap items-center justify-between text-[10px] text-gray-500 border-t border-[#1C1C1C] gap-2">
        <div className="flex items-center space-x-3">
          <span className="flex items-center gap-1 text-[#00FF41]">
            <Cpu className="w-3 h-3 text-[#00FF41]" />
            <span>STREAM: ACTIVE_WEBSOCKET_REST_V2</span>
          </span>
          <span className="hidden sm:inline text-gray-600">|</span>
          <span className="hidden sm:inline">ALGO: HMAC_SHA256</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-gray-400">STATUS:</span>
          <span className="text-[#00FF41] font-bold uppercase">ZERO_WITHDRAWAL_HARDENED</span>
        </div>
      </div>
    </div>
  );
};
