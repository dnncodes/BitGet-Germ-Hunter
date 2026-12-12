import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Zap, 
  TrendingUp, 
  AlertTriangle, 
  Check, 
  X, 
  Sliders, 
  Lock, 
  ArrowUpRight, 
  Sparkles, 
  Percent, 
  DollarSign, 
  Layers,
  Terminal,
  Activity
} from 'lucide-react';
import { GoldenGerm } from '../types';
import { bitgetService, BITGET_SUPPORTED_PAIRS } from '../utils/bitgetService';
import { BitgetAccountBalance, BitgetOrder } from '../types/bitget';
import { PreFlightRiskCheckModal } from './PreFlightRiskCheckModal';
import { haptic } from '../utils/hapticFeedback';
import { PasteButton } from './PasteButton';
import { securityGateway } from '../utils/securityGatewayService';
import { SecurityAuthGuardModal } from './SecurityAuthGuardModal';

interface BitgetSnipeModalProps {
  gem: GoldenGerm;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToBitgetTerminal?: () => void;
}

export const BitgetSnipeModal: React.FC<BitgetSnipeModalProps> = ({
  gem,
  isOpen,
  onClose,
  onNavigateToBitgetTerminal
}) => {
  const [orderType, setOrderType] = useState<'market' | 'limit'>('limit');
  const [allocationPct, setAllocationPct] = useState<number>(5);
  const [customUsdAmount, setCustomUsdAmount] = useState<string>('');
  const [stopLossPct, setStopLossPct] = useState<number>(-15);
  const [takeProfit1Pct, setTakeProfit1Pct] = useState<number>(100); // 2x
  const [takeProfit2Pct, setTakeProfit2Pct] = useState<number>(400); // 5x
  
  const [isExecuting, setIsExecuting] = useState(false);
  const [showPreFlight, setShowPreFlight] = useState(false);
  const [showAuthGuard, setShowAuthGuard] = useState(false);
  const [executionResult, setExecutionResult] = useState<{ success: boolean; order?: BitgetOrder; error?: string } | null>(null);
  const [liveBitgetPrice, setLiveBitgetPrice] = useState<number | null>(null);
  const [liveBidAsk, setLiveBidAsk] = useState<{ bestBid: number; bestAsk: number; spreadPct: number; bidDepthUsd: number; askDepthUsd: number; quoteVolume24h?: number } | null>(null);
  const [isLoadingOrderbook, setIsLoadingOrderbook] = useState(false);
  
  const availableUsdt = bitgetService.getAvailableUsdt();
  const creds = bitgetService.getCredentials();
  const pairDetails = bitgetService.getBitgetPairDetails(gem.ticker);
  const isDirectPair = bitgetService.isGemAvailableOnBitget(gem.ticker);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoadingOrderbook(true);

    Promise.all([
      fetch(`/api/bitget/ticker?symbol=${encodeURIComponent(pairDetails.symbol)}`).then(r => r.ok ? r.json() : null).catch(() => null),
      bitgetService.fetchBitgetOrderbook(pairDetails.symbol, 12).catch(() => null)
    ]).then(([tickerRes, obRes]) => {
      if (!active) return;
      if (tickerRes?.listed && tickerRes?.ticker?.lastPr > 0) {
        setLiveBitgetPrice(tickerRes.ticker.lastPr);
        setLiveBidAsk(prev => ({
          bestBid: obRes?.bestBid || tickerRes.ticker.bidPr || tickerRes.ticker.lastPr,
          bestAsk: obRes?.bestAsk || tickerRes.ticker.askPr || tickerRes.ticker.lastPr,
          spreadPct: obRes?.spreadPct ?? tickerRes.ticker.spreadPct ?? 0,
          bidDepthUsd: obRes?.bidDepthUsd || prev?.bidDepthUsd || 0,
          askDepthUsd: obRes?.askDepthUsd || prev?.askDepthUsd || 0,
          quoteVolume24h: tickerRes.ticker.quoteVolume || 0,
        }));
      } else if (obRes?.listed) {
        setLiveBidAsk({
          bestBid: obRes.bestBid,
          bestAsk: obRes.bestAsk,
          spreadPct: obRes.spreadPct,
          bidDepthUsd: obRes.bidDepthUsd,
          askDepthUsd: obRes.askDepthUsd,
        });
      }
    }).finally(() => {
      if (active) setIsLoadingOrderbook(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen, pairDetails.symbol]);

  // Prefer live Bitget Spot lastPr when listed, else fall back to verified DEX price
  const currentPrice = (liveBitgetPrice && liveBitgetPrice > 0)
    ? liveBitgetPrice
    : (gem.bitget_market?.listed && gem.bitget_market.lastPr && gem.bitget_market.lastPr > 0)
      ? gem.bitget_market.lastPr
      : gem.current_price;
  const computedUsd = customUsdAmount 
    ? parseFloat(customUsdAmount) || 0 
    : (availableUsdt * (allocationPct / 100));

  const computedTokenSize = currentPrice > 0 ? Number((computedUsd / currentPrice).toFixed(pairDetails.sizeDecimals)) : 0;
  const calculatedStopLossPrice = Number((currentPrice * (1 + stopLossPct / 100)).toFixed(pairDetails.priceDecimals));
  const calculatedTakeProfit1Price = Number((currentPrice * (1 + takeProfit1Pct / 100)).toFixed(pairDetails.priceDecimals));
  const calculatedTakeProfit2Price = Number((currentPrice * (1 + takeProfit2Pct / 100)).toFixed(pairDetails.priceDecimals));

  if (!isOpen) return null;

  const handleOpenPreFlight = () => {
    haptic.playTerminalBlip('click');
    const secStatus = securityGateway.getStatus();
    if ((secStatus.isBiometricEnrolled || secStatus.is2FAEnabled) && !secStatus.isSessionUnlocked) {
      setShowAuthGuard(true);
      return;
    }
    setShowPreFlight(true);
  };

  const handleExecuteDirectly = async () => {
    setIsExecuting(true);
    setExecutionResult(null);
    setShowPreFlight(false);
    haptic.playTerminalBlip('click');

    try {
      const res = await bitgetService.executeSnipe({
        gem,
        orderType,
        customUsdAmount: computedUsd,
        customStopLossPrice: calculatedStopLossPrice,
        customTakeProfitPrice: calculatedTakeProfit1Price,
        customTakeProfit2Price: calculatedTakeProfit2Price,
        triggerReason: `Manual 1-Click Snipe from GoldenGermCard | Score: ${gem.audit.asymmetric_score}/100`
      });

      setExecutionResult(res);
      if (res.success) {
        haptic.triggerVisualFlash(`modal-bitget-snipe-${gem.ticker.toLowerCase()}`, 'success');
        haptic.playTerminalBlip('success');
      } else {
        haptic.triggerVisualFlash(`modal-bitget-snipe-${gem.ticker.toLowerCase()}`, 'fail');
        haptic.playTerminalBlip('fail');
      }
    } catch (e: any) {
      setExecutionResult({ success: false, error: e.message || 'Execution failed' });
      haptic.triggerVisualFlash(`modal-bitget-snipe-${gem.ticker.toLowerCase()}`, 'fail');
      haptic.playTerminalBlip('fail');
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div 
      id={`modal-bitget-snipe-${gem.ticker.toLowerCase()}`}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="bg-[#0D0D0D] border border-[#333] max-w-xl w-full p-4 sm:p-6 shadow-2xl relative font-mono text-xs max-h-[94vh] flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: '0 20px 50px rgba(0,0,0,0.95), 0 0 30px rgba(0,255,65,0.1)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#222] pb-3 mb-4 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-[#00FF41]/10 border border-[#00FF41]/40 text-[#00FF41]">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white font-sans uppercase tracking-wider">
                  Bitget Spot Snipe Terminal: ${gem.ticker}
                </h3>
                <span className="text-[9px] px-1.5 py-0.5 bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-bold uppercase">
                  {creds.environment === 'live' ? 'LIVE SPOT V2' : 'DEMO SANDBOX'}
                </span>
              </div>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Automated Bracket Execution with SL/TP Safeguards & HMAC Anti-Replay Nonce.
              </p>
            </div>
          </div>

          <button 
            id={`btn-close-bitget-snipe-${gem.ticker}`}
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1 border border-[#333] bg-[#141414] hover:bg-[#202020] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Success Confirmation Screen */}
        {executionResult?.success ? (
          <div className="space-y-4 py-2">
            <div className="p-4 bg-[#00FF41]/10 border border-[#00FF41] text-[#00FF41] space-y-2">
              <div className="flex items-center space-x-2">
                <Check className="w-5 h-5 text-[#00FF41]" />
                <h4 className="font-bold text-sm font-sans uppercase">
                  ORDER FILLED ON BITGET SPOT!
                </h4>
              </div>
              <p className="text-xs text-gray-300">
                Successfully executed BUY order for <span className="font-bold text-white">{executionResult.order?.size} ${gem.ticker}</span> @ ${executionResult.order?.price} (Total: ${executionResult.order?.totalUsd.toFixed(2)} USDT).
              </p>
              <div className="pt-2 border-t border-[#00FF41]/30 grid grid-cols-2 gap-2 text-[10px] text-gray-300">
                <div>• Order ID: <span className="text-white">{executionResult.order?.id}</span></div>
                <div>• Client OID: <span className="text-white">{executionResult.order?.clientOid}</span></div>
                <div>• Stop-Loss Protected: <span className="text-red-400 font-bold">${executionResult.order?.stopLossPrice}</span></div>
                <div>• Take-Profit 1: <span className="text-[#00FF41] font-bold">${executionResult.order?.takeProfitPrice}</span></div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#222]">
              {onNavigateToBitgetTerminal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToBitgetTerminal();
                  }}
                  className="px-4 py-2 bg-[#1A1A1A] hover:bg-[#252525] text-[#D4AF37] border border-[#D4AF37]/50 text-xs font-bold flex items-center space-x-1.5 transition-all"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>VIEW IN BITGET TERMINAL</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#00FF41] text-black font-bold text-xs ml-auto transition-all"
              >
                DONE
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            
            {/* Error banner if any */}
            {executionResult?.error && (
              <div className="p-3 bg-red-950/40 border border-red-500/80 text-red-300 text-xs flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Execution Error: </span>
                  <span>{executionResult.error}</span>
                </div>
              </div>
            )}

            {/* Pair & Balance Matrix */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-black border border-[#222] p-2.5">
              <div>
                <span className="text-[10px] text-gray-500 uppercase block">Bitget Symbol</span>
                <span className="text-white font-bold">{pairDetails.symbol}</span>
                {isDirectPair ? (
                  <span className="text-[9px] text-[#00FF41] block">Direct Spot Pair</span>
                ) : (
                  <span className="text-[9px] text-yellow-500 block">Unlisted (DEX Only)</span>
                )}
              </div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase block">
                  {liveBitgetPrice ? 'Live Bitget Price' : 'DEX Reference Price'}
                </span>
                <span className="text-[#D4AF37] font-bold">
                  ${currentPrice < 0.01 ? currentPrice.toFixed(6) : currentPrice.toFixed(4)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase block">Available USDT</span>
                <span className="text-[#00FF41] font-bold">
                  ${availableUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase block">Asymmetric Score</span>
                <span className="text-[#00FF41] font-bold">{gem.audit.asymmetric_score}/100</span>
              </div>
            </div>

            {/* Live Bitget Orderbook Bid/Ask & Liquidity Depth Strip */}
            <div className="bg-[#111] border border-[#242424] px-2.5 py-2 text-[10px] flex flex-wrap items-center justify-between gap-2">
              {isLoadingOrderbook ? (
                <span className="text-gray-400">Syncing live Bitget Spot V2 orderbook depth...</span>
              ) : liveBidAsk ? (
                <>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-gray-400">
                      Bid: <strong className="text-[#00FF41]">${liveBidAsk.bestBid.toFixed(pairDetails.priceDecimals)}</strong>
                    </span>
                    <span className="text-gray-400">
                      Ask: <strong className="text-red-400">${liveBidAsk.bestAsk.toFixed(pairDetails.priceDecimals)}</strong>
                    </span>
                    <span className="text-gray-400">
                      Spread: <strong className="text-cyan-300">{liveBidAsk.spreadPct.toFixed(3)}%</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-gray-400">
                    <span>
                      Top-12 Depth: <strong className="text-white">${Math.round(liveBidAsk.bidDepthUsd + liveBidAsk.askDepthUsd).toLocaleString()}</strong>
                    </span>
                    {typeof liveBidAsk.quoteVolume24h === 'number' && liveBidAsk.quoteVolume24h > 0 && (
                      <span>
                        24h Vol: <strong className="text-[#D4AF37]">${Math.round(liveBidAsk.quoteVolume24h).toLocaleString()}</strong>
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-amber-300">
                  {pairDetails.symbol} is not actively listed on Bitget Spot V2 orderbooks — execution will require DEX swap routing.
                </span>
              )}
            </div>

            {/* Order Type Selector */}
            <div>
              <label className="text-[10px] text-gray-400 font-bold uppercase mb-1.5 block">
                Execution Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrderType('limit')}
                  className={`py-2 px-3 border text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                    orderType === 'limit'
                      ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37]'
                      : 'bg-black text-gray-400 border-[#262626] hover:text-white'
                  }`}
                >
                  <span>Limit Order (Best Bid/Ask)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('market')}
                  className={`py-2 px-3 border text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                    orderType === 'market'
                      ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41]'
                      : 'bg-black text-gray-400 border-[#262626] hover:text-white'
                  }`}
                >
                  <span>Market Snipe (Instant)</span>
                </button>
              </div>
            </div>

            {/* Position Sizing Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] text-gray-400 font-bold uppercase">
                  Position Sizing (% of USDT Balance)
                </label>
                <div className="flex items-center space-x-2">
                  <PasteButton 
                    onPaste={(text) => {
                      const num = text.replace(/[^0-9.]/g, '');
                      if (num) {
                        setCustomUsdAmount(num);
                        setAllocationPct(0);
                      }
                    }}
                    label="Paste USDT"
                  />
                  <span className="text-[#00FF41] font-bold text-xs">
                    ${computedUsd.toFixed(2)} USDT ({computedTokenSize.toLocaleString()} ${gem.ticker})
                  </span>
                </div>
              </div>

              {/* Percentage Chips */}
              <div className="grid grid-cols-5 gap-1.5">
                {[2, 5, 10, 20, 35].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      setAllocationPct(pct);
                      setCustomUsdAmount('');
                    }}
                    className={`py-1.5 border text-xs font-bold transition-colors ${
                      allocationPct === pct && !customUsdAmount
                        ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]'
                        : 'bg-[#141414] text-gray-400 border-[#262626] hover:text-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>

              {/* Custom Dollar Input */}
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold">$</span>
                <input
                  type="number"
                  value={customUsdAmount}
                  onChange={(e) => setCustomUsdAmount(e.target.value)}
                  placeholder={`Or enter custom USDT amount (Max: $${Math.min(availableUsdt, 1000).toFixed(0)})`}
                  className="w-full pl-7 pr-3 py-1.5 bg-black border border-[#262626] text-white text-xs font-mono focus:outline-none focus:border-[#00FF41]"
                />
              </div>
            </div>

            {/* Automated Bracket Targets (Stop Loss & Take Profit) */}
            <div className="p-3 bg-black border border-[#222] space-y-2">
              <div className="flex items-center justify-between text-[10px] text-gray-400 font-bold uppercase border-b border-[#1A1A1A] pb-1">
                <span className="flex items-center space-x-1">
                  <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
                  <span>Automated Bracket Defense</span>
                </span>
                <span className="text-gray-500">Auto-Attached to Order</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {/* Stop Loss */}
                <div className="p-2 bg-[#121212] border border-red-900/40">
                  <span className="text-[9px] text-red-400 block font-bold">STOP LOSS ({stopLossPct}%)</span>
                  <span className="text-white font-bold block mt-0.5">${calculatedStopLossPrice}</span>
                  <span className="text-[9px] text-gray-500 block">Max Loss: -${(computedUsd * (Math.abs(stopLossPct) / 100)).toFixed(2)}</span>
                </div>

                {/* Take Profit 1 */}
                <div className="p-2 bg-[#121212] border border-emerald-900/40">
                  <span className="text-[9px] text-[#00FF41] block font-bold">TP1 (+{takeProfit1Pct}% / 2x)</span>
                  <span className="text-white font-bold block mt-0.5">${calculatedTakeProfit1Price}</span>
                  <span className="text-[9px] text-gray-500 block">Exit 50% Position</span>
                </div>

                {/* Take Profit 2 */}
                <div className="p-2 bg-[#121212] border border-[#D4AF37]/40">
                  <span className="text-[9px] text-[#D4AF37] block font-bold">TP2 (+{takeProfit2Pct}% / 5x)</span>
                  <span className="text-white font-bold block mt-0.5">${calculatedTakeProfit2Price}</span>
                  <span className="text-[9px] text-gray-500 block">Exit 50% Moonbag</span>
                </div>
              </div>
            </div>

            {/* High-Tech Security Safeguard Bar */}
            <div className="p-2.5 bg-[#121212] border border-[#262626] text-[10px] space-y-1">
              <div className="flex items-center justify-between text-gray-400">
                <span className="flex items-center space-x-1">
                  <Lock className="w-3 h-3 text-[#00FF41]" />
                  <span>Withdrawal Permission: <strong className="text-[#00FF41]">BLOCKED (SAFE)</strong></span>
                </span>
                <span>HMAC Replay Tolerance: <strong className="text-white">&lt; 30ms</strong></span>
              </div>
              <div className="flex items-center justify-between text-gray-400">
                <span>Anti-Slippage Ceiling: <strong className="text-white">1.5% MAX</strong></span>
                <span>Oracle Sanity Guard: <strong className="text-[#00FF41]">ACTIVE</strong></span>
              </div>
            </div>

            {/* Action Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-[#222] shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 bg-[#141414] hover:bg-[#202020] text-gray-400 hover:text-white border border-[#333] text-xs transition-colors"
              >
                CANCEL
              </button>

              <button
                type="button"
                id={`btn-confirm-bitget-snipe-${gem.ticker}`}
                disabled={isExecuting || computedUsd <= 0}
                onClick={handleOpenPreFlight}
                className="px-5 py-2 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs flex items-center space-x-2 transition-all shadow-[0_0_15px_rgba(0,255,65,0.3)] disabled:opacity-50"
              >
                {isExecuting ? (
                  <>
                    <Activity className="w-4 h-4 animate-spin" />
                    <span>TRANSMITTING ORDER...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-black" />
                    <span>PRE-FLIGHT RISK AUDIT & SNIPE (${computedUsd.toFixed(2)} USDT)</span>
                  </>
                )}
              </button>
            </div>

          </div>
        )}

        {/* Mandatory Pre-Flight Risk Check Modal Clearance */}
        {showPreFlight && (
          <PreFlightRiskCheckModal
            orderDetails={{
              gem,
              orderType,
              price: currentPrice,
              size: computedTokenSize,
              totalUsd: computedUsd,
              stopLossPct,
              takeProfit1Pct,
              takeProfit2Pct
            }}
            onConfirmExecution={handleExecuteDirectly}
            onCancel={() => setShowPreFlight(false)}
            isExecuting={isExecuting}
          />
        )}

        {/* Security Auth Guard Modal */}
        <SecurityAuthGuardModal
          isOpen={showAuthGuard}
          onClose={() => setShowAuthGuard(false)}
          onAuthenticated={() => {
            setShowAuthGuard(false);
            setShowPreFlight(true);
          }}
          title="Hardware Security Verification Required"
          description={`Authenticate via Touch ID / Face ID or 2FA code to execute real trade for ${gem.token_name} ($${gem.ticker}).`}
        />

      </div>
    </div>
  );
};
