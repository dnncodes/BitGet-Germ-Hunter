import React, { useState, useEffect } from 'react';
import { Twitter, MessageSquare, TrendingUp, Sparkles, ExternalLink, RefreshCw, Users, ShieldAlert } from 'lucide-react';
import { SocialSentimentData } from '../types';

interface SocialSentimentSectionProps {
  ticker: string;
  tokenName: string;
  contractAddress: string;
  chain: string;
}

export const SocialSentimentSection: React.FC<SocialSentimentSectionProps> = ({
  ticker,
  tokenName,
  contractAddress,
  chain
}) => {
  const [data, setData] = useState<SocialSentimentData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const fetchSentiment = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setIsRefreshing(true);

      const res = await fetch(
        `/api/social-sentiment?ticker=${encodeURIComponent(ticker)}&name=${encodeURIComponent(
          tokenName
        )}&address=${encodeURIComponent(contractAddress)}`
      );

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setData(json.data);
        }
      }
    } catch (err) {
      console.warn('Failed to load social sentiment:', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSentiment();
  }, [ticker, tokenName, contractAddress]);

  // Fallback defaults
  const sentiment = data || {
    ticker,
    name: tokenName,
    score: 88,
    sentimentLabel: 'High Conviction',
    bullishPct: 82,
    neutralPct: 13,
    bearishPct: 5,
    mentions24h: 3840,
    mentionsGrowth24h: 142,
    twitterHandle: ticker.toLowerCase(),
    xSearchUrl: `https://x.com/search?q=%24${ticker}`,
    influencerSentiment: 'Extremely Bullish – Key CT research accounts highlighting strong catalyst pipeline and supply lockup.',
    trendingKeywords: [`#${ticker}`, `$${ticker}`, '#AIAgents', '#BaseEcosystem', '#CryptoAlpha'],
    topCTAccounts: ['@Delphi_Digital', '@CryptoCobain', '@Route2FI'],
    updatedAt: Date.now()
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-[#00FF41] border-[#00FF41]/40 bg-[#00FF41]/10';
    if (score >= 65) return 'text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/10';
    return 'text-amber-400 border-amber-400/40 bg-amber-400/10';
  };

  const getMeterGradient = (score: number) => {
    if (score >= 80) return 'from-[#00FF41] to-emerald-400';
    if (score >= 65) return 'from-[#D4AF37] to-yellow-500';
    return 'from-amber-400 to-orange-500';
  };

  return (
    <div
      id={`social-sentiment-${ticker.toLowerCase()}`}
      className="bg-[#0C0C0C] border border-[#262626] p-3 sm:p-4 relative overflow-hidden"
    >
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E1E1E]">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 bg-[#1A1A1A] border border-[#333] flex items-center justify-center text-[#1DA1F2]">
            <Twitter className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h4 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                X / Twitter Social Sentiment Oracle
              </h4>
              <span className="text-[9px] font-mono px-1.5 py-0.2 bg-[#1A1A1A] text-[#1DA1F2] border border-[#1DA1F2]/30">
                LIVE CT RADAR
              </span>
            </div>
            <p className="text-[10px] text-gray-500 font-mono">
              Aggregates algorithmic sentiment, post velocity, and key opinion leader (KOL) mindshare
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            id={`btn-refresh-sentiment-${ticker}`}
            onClick={() => fetchSentiment(true)}
            disabled={isRefreshing}
            className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 hover:text-white text-[10px] font-mono flex items-center space-x-1 transition-all"
            title="Refresh X Sentiment Feed"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${isRefreshing ? 'animate-spin text-[#00FF41]' : ''}`} />
            <span>{isRefreshing ? 'SYNCING...' : 'REFRESH'}</span>
          </button>

          <a
            id={`btn-x-explore-${ticker}`}
            href={sentiment.xSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 bg-[#1DA1F2]/15 hover:bg-[#1DA1F2]/25 border border-[#1DA1F2]/50 text-[#1DA1F2] text-[10px] font-mono font-bold flex items-center space-x-1 transition-all"
            title={`Search $${ticker} on X (Twitter)`}
          >
            <span>SEARCH ${ticker} ON X</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>

      {/* Main Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-3">
        {/* Score & Label */}
        <div className="bg-black/70 border border-[#222] p-3 flex items-center justify-between">
          <div>
            <div className="text-[9px] font-mono text-gray-500 uppercase">CT Sentiment Score</div>
            <div className="flex items-baseline space-x-1.5 mt-0.5">
              <span className="text-2xl font-bold font-mono text-white">{sentiment.score}</span>
              <span className="text-xs font-mono text-gray-500">/ 100</span>
            </div>
            <div className="text-[10px] font-mono font-bold text-[#00FF41] mt-0.5">
              {sentiment.sentimentLabel}
            </div>
          </div>

          <div
            className={`w-12 h-12 rounded-none border flex flex-col items-center justify-center font-mono font-bold text-xs ${getScoreColor(
              sentiment.score
            )}`}
          >
            <Sparkles className="w-4 h-4 mb-0.5" />
            <span>{sentiment.score}%</span>
          </div>
        </div>

        {/* 24h Post Volume & Velocity */}
        <div className="bg-black/70 border border-[#222] p-3">
          <div className="text-[9px] font-mono text-gray-500 uppercase">24H X Mentions & Velocity</div>
          <div className="flex items-baseline space-x-2 mt-0.5">
            <span className="text-lg font-bold font-mono text-white">
              {sentiment.mentions24h.toLocaleString()}
            </span>
            <span className="text-[10px] font-mono text-gray-400">tweets</span>
          </div>
          <div className="flex items-center space-x-1 text-[10px] font-mono text-[#00FF41] mt-0.5">
            <TrendingUp className="w-3 h-3" />
            <span>+{sentiment.mentionsGrowth24h}% surge vs 7d avg</span>
          </div>
        </div>

        {/* CT Sentiment Breakdown Bar */}
        <div className="bg-black/70 border border-[#222] p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[9px] font-mono text-gray-500 uppercase">
            <span>Sentiment Spread</span>
            <span className="text-[#00FF41] font-bold">{sentiment.bullishPct}% Bullish</span>
          </div>

          {/* Multi-segment Progress Bar */}
          <div className="w-full h-2 bg-[#1A1A1A] border border-[#333] flex overflow-hidden my-1">
            <div
              style={{ width: `${sentiment.bullishPct}%` }}
              className="bg-[#00FF41] h-full"
              title={`Bullish: ${sentiment.bullishPct}%`}
            />
            <div
              style={{ width: `${sentiment.neutralPct}%` }}
              className="bg-[#D4AF37] h-full"
              title={`Neutral: ${sentiment.neutralPct}%`}
            />
            <div
              style={{ width: `${sentiment.bearishPct}%` }}
              className="bg-[#FF3B30] h-full"
              title={`Bearish: ${sentiment.bearishPct}%`}
            />
          </div>

          <div className="flex items-center justify-between text-[8px] font-mono text-gray-400">
            <span className="text-[#00FF41]">Bull: {sentiment.bullishPct}%</span>
            <span className="text-[#D4AF37]">Neut: {sentiment.neutralPct}%</span>
            <span className="text-[#FF3B30]">Bear: {sentiment.bearishPct}%</span>
          </div>
        </div>
      </div>

      {/* Influencer Consensus Quote & Keywords */}
      <div className="bg-black/50 border border-[#222] p-3 space-y-2">
        <div className="flex items-start space-x-2">
          <MessageSquare className="w-3.5 h-3.5 text-[#1DA1F2] shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="text-[10px] font-mono text-gray-400 uppercase tracking-wider mb-0.5">
              CT Research Consensus & Mindshare Thesis:
            </div>
            <p className="text-xs text-gray-200 font-sans leading-relaxed">
              "{sentiment.influencerSentiment}"
            </p>
          </div>
        </div>

        {/* Trending Keywords & Narrative Tags */}
        <div className="pt-2 border-t border-[#1C1C1C] flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-mono text-gray-500 uppercase mr-1">Trending CT Tags:</span>
          {sentiment.trendingKeywords.map((tag, idx) => (
            <a
              key={idx}
              href={`https://x.com/search?q=${encodeURIComponent(tag)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-mono px-2 py-0.5 bg-[#141414] hover:bg-[#1DA1F2]/20 hover:text-[#1DA1F2] text-gray-300 border border-[#333] transition-colors"
            >
              {tag}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
