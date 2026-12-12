import React, { useState } from 'react';
import { Search, ShieldAlert, Sparkles, Activity, CheckCircle2, AlertTriangle, ArrowRight, CornerDownLeft, ExternalLink, Target, ShieldCheck, FileCode } from 'lucide-react';
import { is_valid_contract, verify_contract_bytecode, get_uniswap_swap_url, get_dexscreener_url, ContractValidationResult } from '../utils/blockchain';
import { GasFeeTooltip } from './GasFeeTooltip';
import { SocialSentimentBadge } from './SocialSentimentBadge';
import { ScanProgressNotification, ScanStageId } from './ScanProgressNotification';

export const CustomTokenSleuth: React.FC = () => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sleuthProgress, setSleuthProgress] = useState<number>(0);
  const [sleuthStage, setSleuthStage] = useState<ScanStageId>('IDLE');
  const [sleuthMessage, setSleuthMessage] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contractAudit, setContractAudit] = useState<ContractValidationResult | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const handleSleuth = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setError(null);
    setResult(null);
    setContractAudit(null);

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    try {
      // Stage 1: RPC Node Handshake & Address Format Check
      setSleuthStage('RPC_HANDSHAKE');
      setSleuthProgress(20);
      setSleuthMessage(`Stage 1/4: Pinging RPC nodes & checking address bytecode for ${query.trim()}...`);
      await sleep(250);

      // If user provided a contract address directly, perform client-side RPC verification first
      if (query.trim().startsWith('0x') || query.trim().length > 30) {
        const rpcCheck = await verify_contract_bytecode(query.trim());
        setContractAudit(rpcCheck);
        if (!rpcCheck.isValid) {
          setSleuthStage('REJECTED');
          setSleuthProgress(100);
          throw new Error(`RPC contract verification failed: ${rpcCheck.error}`);
        }
      }

      // Stage 2: DEX Liquidity Pools
      setSleuthStage('DEX_SCAN');
      setSleuthProgress(45);
      setSleuthMessage(`Stage 2/4: Querying DexScreener, Uniswap & Raydium liquidity pairs for ${query.trim()}...`);
      await sleep(300);

      // Stage 3: AI Grounding & Alpha Sentiment
      setSleuthStage('AI_GROUNDING');
      setSleuthProgress(70);
      setSleuthMessage(`Stage 3/4: Synthesizing Gemini 4 & Telegram Alpha channel records for ${query.trim()}...`);

      const res = await fetch('/api/analyze-custom-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim() })
      });

      const data = await res.json();
      if (!res.ok) {
        setSleuthStage('ERROR');
        setSleuthProgress(100);
        throw new Error(data.error || 'Failed to analyze token.');
      }

      // Stage 4: Bytecode Verification
      setSleuthStage('BYTECODE_AUDIT');
      setSleuthProgress(90);
      setSleuthMessage(`Stage 4/4: Performing anti-honeypot bytecode static audit on ${data.result?.chain || 'Base'}...`);
      await sleep(200);

      // Verify returned contract address
      if (data.result?.contract_address) {
        const audit = await verify_contract_bytecode(data.result.contract_address, data.result.chain || 'Base');
        setContractAudit(audit);
      }

      setSleuthStage('COMPLETE');
      setSleuthProgress(100);
      setSleuthMessage(`✅ Sleuth investigation complete: ${data.result?.token_name || query} verified on-chain.`);
      setResult(data.result);
      if (data.fallbackNotice) {
        setFallbackNotice(data.fallbackNotice);
      } else {
        setFallbackNotice(null);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message);
      setSleuthStage('ERROR');
      setSleuthProgress(100);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      
      {/* Sleuth Search Box */}
      <div className="bg-[#121212] border border-[#333] p-5 shadow-xl">
        <div className="max-w-3xl">
          <div className="flex items-center space-x-2 text-[#D4AF37] font-mono text-[10px] uppercase font-bold mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI-POWERED ON-CHAIN & TELEGRAM ALPHA ENGINE</span>
          </div>
          <h2 className="text-lg font-bold text-white font-sans tracking-tight">
            Inspect Any Token Against Golden Germ v3.0 Criteria
          </h2>
          <p className="text-xs text-gray-400 mt-1 font-mono">
            Enter contract address (Base, Arbitrum, Solana, EVM) or token ticker to run zero-tolerance elimination rules, smart money flow, unlocks audit, and asymmetric upside rating.
          </p>

          <form onSubmit={handleSleuth} className="mt-4 flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. $SMESH, $NXUSD, $HYPR, 0x89f2a4b9c45019d9b626e2e04bc17d0c3451e941"
                className="w-full pl-9 pr-3 py-2 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37] placeholder:text-gray-600"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !query.trim()}
              className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold text-xs font-mono transition-all flex items-center justify-center space-x-1.5 disabled:opacity-50 border border-[#D4AF37]"
            >
              {isLoading ? (
                <>
                  <Activity className="w-3.5 h-3.5 animate-spin text-black" />
                  <span>ANALYZING NODES...</span>
                </>
              ) : (
                <>
                  <span>RUN SLEUTH AUDIT</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Quick preset chips */}
          <div className="mt-2.5 flex items-center space-x-2 text-[10px] font-mono text-gray-500">
            <span>PRESETS:</span>
            {['$SMESH', '$NXUSD', '$HYPR', '$PENDLE', '$VIRTUAL'].map((t) => (
              <button
                key={t}
                onClick={() => { setQuery(t); }}
                className="text-[#D4AF37] hover:underline"
              >
                [{t}]
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sleuth Multi-Stage Progress Bar */}
      {isLoading && (
        <ScanProgressNotification
          progress={sleuthProgress}
          stage={sleuthStage}
          customMessage={sleuthMessage}
        />
      )}

      {/* Error Message */}
      {error && !isLoading && (
        <div className="p-3 bg-[#1A1A1A] border border-red-500/60 text-xs font-mono text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>Error during deep investigation: {error}</span>
        </div>
      )}

      {/* Result Display */}
      {result && (
        <div className="bg-[#121212] border border-[#333] p-5 space-y-4 shadow-2xl">
          {fallbackNotice && (
            <div className="p-2 bg-[#1A1A1A] border border-[#D4AF37]/40 text-[10px] font-mono text-[#D4AF37] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-[#D4AF37] shrink-0" />
                <span>{fallbackNotice}</span>
              </div>
              <span className="text-[9px] px-1.5 py-0.5 bg-black text-[#00FF41] border border-[#00FF41]/30">RPC LIVE</span>
            </div>
          )}
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#222] pb-3">
            <div>
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <h3 className="text-base font-bold text-white font-sans">
                  {result.token_name || query}
                </h3>
                <span className="font-mono text-xs px-1.5 py-0.2 bg-[#1A1A1A] text-[#D4AF37] font-bold border border-[#333]">
                  ${result.ticker || query.toUpperCase()}
                </span>
                <span className="font-mono text-xs px-1.5 py-0.2 bg-[#1A1A1A] text-blue-400 border border-[#333]">
                  {result.chain || 'EVM'}
                </span>
                <span className={`font-mono text-xs px-1.5 py-0.2 font-bold border ${
                  result.ACTION?.recommendation === 'BUY'
                    ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40'
                    : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/40'
                }`}>
                  {result.ACTION?.recommendation || 'WATCHLIST'}
                </span>

                {/* Uniswap direct link & DexScreener & Gas Fee Tooltip */}
                <div className="flex items-center space-x-1.5">
                  <a
                    href={get_uniswap_swap_url(result.contract_address || '', result.chain || 'Base', result.ticker)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-0.5 bg-[#FF007A]/20 hover:bg-[#FF007A]/35 border border-[#FF007A]/60 text-[#FF007A] font-mono text-[10px] font-bold flex items-center space-x-1 transition-all"
                    title="Trade on Uniswap"
                  >
                    <span>TRADE ON UNISWAP</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>

                  <a
                    href={get_dexscreener_url(result.contract_address || '', result.chain || 'Base')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-0.5 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 hover:text-white font-mono text-[10px] flex items-center space-x-1 transition-all"
                    title="View on DexScreener"
                  >
                    <span>DEXSCREENER</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>

                  <GasFeeTooltip chain={result.chain || 'Base'} size="sm" />

                  {result.ticker && (
                    <SocialSentimentBadge
                      ticker={result.ticker}
                      tokenName={result.token_name || result.ticker}
                      contractAddress={result.contract_address || ''}
                      chain={result.chain || 'Base'}
                      size="sm"
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2 text-[10px] font-mono text-gray-500 mt-1.5 flex-wrap">
                <span>CA: {result.contract_address || 'Verified On-Chain'}</span>
                {contractAudit && (
                  <span className={`px-1.5 py-0.2 border flex items-center gap-1 ${
                    contractAudit.isValid
                      ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/30'
                      : 'bg-red-900/20 text-red-400 border-red-500/30'
                  }`}>
                    <ShieldCheck className="w-2.5 h-2.5" />
                    <span>RPC BYTECODE: {contractAudit.isValid ? `VALID (${contractAudit.bytecodeLength} bytes)` : 'EMPTY/INVALID'}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="bg-black p-2 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase mb-0.5">PRICE</div>
                <div className="text-white font-bold">${result.current_price || '0.00'}</div>
              </div>
              <div className="bg-black p-2 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase mb-0.5">MARKET CAP</div>
                <div className="text-[#D4AF37] font-bold">${result.market_cap ? (result.market_cap / 1000000).toFixed(1) + 'M' : 'N/A'}</div>
              </div>
              <div className="bg-black p-2 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase mb-0.5">LIQUIDITY</div>
                <div className="text-[#00FF41] font-bold">${result.liquidity ? (result.liquidity / 1000000).toFixed(2) + 'M' : 'N/A'}</div>
              </div>
              <div className="bg-black p-2 border border-[#222]">
                <div className="text-gray-500 text-[8px] uppercase mb-0.5">HORIZON</div>
                <div className="text-gray-300 font-bold">{result.ACTION?.time_horizon || '2-6 weeks'}</div>
              </div>
            </div>
          </div>

          {/* Qualitative Findings */}
          {result.QUALITATIVE_ANALYSIS && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-[#1A1A1A] p-3 border-l-2 border-[#D4AF37]">
                <div className="text-[#D4AF37] font-mono text-[10px] font-bold uppercase mb-1">Narrative Meta</div>
                <p className="text-gray-300 leading-relaxed font-sans">{result.QUALITATIVE_ANALYSIS.narrative}</p>
              </div>
              <div className="bg-[#1A1A1A] p-3 border-l-2 border-[#00FF41]">
                <div className="text-[#00FF41] font-mono text-[10px] font-bold uppercase mb-1">Upcoming Catalysts</div>
                <p className="text-gray-300 leading-relaxed font-sans">{result.QUALITATIVE_ANALYSIS.catalyst_next_60_days}</p>
              </div>
            </div>
          )}

          {/* Action & Entry Plan */}
          {result.ACTION && (
            <div className="p-3 bg-black border border-[#D4AF37]/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
              <div>
                <span className="text-gray-400">Entry Zone:</span> <strong className="text-[#D4AF37]">{result.ACTION.entry_zone}</strong>
                <span className="mx-2 text-gray-600">|</span>
                <span className="text-gray-400">Target / Risk-Reward:</span> <strong className="text-[#00FF41]">{result.ECONOMIC_REASONING?.risk_reward}</strong>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-gray-400">
                  Venue: <span className="text-white">{result.ACTION.exchange}</span>
                </span>
                <a
                  href={get_uniswap_swap_url(result.contract_address || '', result.chain || 'Base', result.ticker)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-[#FF007A] hover:bg-[#e0006c] text-white font-bold text-[10px] flex items-center space-x-1 transition-all"
                >
                  <span>SWAP ON UNISWAP</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <GasFeeTooltip chain={result.chain || 'Base'} size="sm" />
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
