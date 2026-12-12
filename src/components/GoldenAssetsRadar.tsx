import React, { useState, useEffect, useCallback } from 'react';
import { GOLDEN_ASSETS_DATABASE, GoldenAsset } from '../data/goldenAssets';
import { 
  Cpu, 
  TrendingUp, 
  ShieldCheck, 
  ExternalLink, 
  ChevronRight, 
  Sparkles, 
  DollarSign, 
  Building2, 
  Target, 
  Award, 
  BarChart3, 
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Zap,
  ArrowUpRight,
  Info,
  Scale,
  Compass,
  Activity,
  Layers,
  RefreshCw
} from 'lucide-react';
import { haptic } from '../utils/hapticFeedback';

interface FinnhubEquityQuote {
  symbol: string;
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  open: number;
  prevClose: number;
  fetchedAt: string;
  source: 'Finnhub';
  verified: boolean;
}

export const GoldenAssetsRadar: React.FC = () => {
  const [assets, setAssets] = useState<GoldenAsset[]>(GOLDEN_ASSETS_DATABASE);
  const [liveQuotes, setLiveQuotes] = useState<Record<string, FinnhubEquityQuote>>({});
  const [finnhubConfigured, setFinnhubConfigured] = useState<boolean | null>(null);
  const [quotesFetchedAt, setQuotesFetchedAt] = useState<string | null>(null);
  const [quotesNotice, setQuotesNotice] = useState<string | null>(null);
  const [isLoadingQuotes, setIsLoadingQuotes] = useState<boolean>(false);
  const [selectedAssetClass, setSelectedAssetClass] = useState<string>('ALL');
  const [onlySoundhoundPeers, setOnlySoundhoundPeers] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedAssetModal, setSelectedAssetModal] = useState<GoldenAsset | null>(null);
  const [showPeerMatrix, setShowPeerMatrix] = useState<boolean>(true);

  const fetchLiveEquityQuotes = useCallback(async () => {
    setIsLoadingQuotes(true);
    try {
      const symbols = GOLDEN_ASSETS_DATABASE.map((a) => a.ticker.toUpperCase()).join(',');
      const res = await fetch(`/api/finnhub/equities?symbols=${encodeURIComponent(symbols)}`);
      const data = await res.json().catch(() => ({}));
      setFinnhubConfigured(Boolean(data.finnhubConfigured ?? data.configured));
      setQuotesFetchedAt(data.fetchedAt || new Date().toISOString());
      setQuotesNotice(data.notice || null);

      const quoteMap: Record<string, FinnhubEquityQuote> = {};
      const quoteList: FinnhubEquityQuote[] = Array.isArray(data.quotes)
        ? data.quotes
        : data.quotes && typeof data.quotes === 'object'
          ? (Object.values(data.quotes) as FinnhubEquityQuote[])
          : [];
      for (const q of quoteList) {
        if (q && typeof q.symbol === 'string' && typeof q.price === 'number' && q.price > 0) {
          quoteMap[q.symbol.toUpperCase()] = q;
        }
      }
      setLiveQuotes(quoteMap);

      if (Object.keys(quoteMap).length > 0) {
        setAssets(
          GOLDEN_ASSETS_DATABASE.map((item) => {
            const q = quoteMap[item.ticker.toUpperCase()];
            if (!q) return item;
            const recalcUpside =
              q.price > 0
                ? Math.round(((item.target_price_bull - q.price) / q.price) * 100)
                : item.asymmetric_upside_pct;
            return {
              ...item,
              current_price: q.price,
              asymmetric_upside_pct: recalcUpside,
            };
          })
        );
      }
    } catch {
      setFinnhubConfigured(false);
      setQuotesNotice('Could not reach /api/finnhub/equities. Showing static reference valuations.');
    } finally {
      setIsLoadingQuotes(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveEquityQuotes();
  }, [fetchLiveEquityQuotes]);

  const filteredAssets = assets.filter(asset => {
    const matchesClass = selectedAssetClass === 'ALL' || asset.asset_class === selectedAssetClass;
    const matchesSoundhound = !onlySoundhoundPeers || asset.comparable_to_soundhound;
    const matchesSearch = searchQuery === '' || 
      asset.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
      asset.asset_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      asset.QUALITATIVE_ANALYSIS.core_thesis.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesClass && matchesSoundhound && matchesSearch;
  });

  const getRatingBadge = (rating: GoldenAsset['analyst_rating']) => {
    switch (rating) {
      case 'STRONG_BUY':
        return 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/50';
      case 'BUY':
        return 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50';
      case 'ACCUMULATE':
      default:
        return 'bg-blue-500/20 text-blue-400 border-blue-500/50';
    }
  };

  const getSentimentBadge = (trend: GoldenAsset['institutional_flow_trend']) => {
    switch (trend) {
      case 'STRONG_INFLOW':
        return { label: 'STRONG INFLOW', color: 'text-[#00FF41] bg-[#00FF41]/10 border-[#00FF41]/40' };
      case 'ACCUMULATION':
        return { label: 'ACCUMULATION', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/40' };
      case 'ROTATION_IN':
        return { label: 'ROTATION IN', color: 'text-[#D4AF37] bg-[#D4AF37]/10 border-[#D4AF37]/40' };
      case 'EXPANDING_POSITION':
      default:
        return { label: 'EXPANDING', color: 'text-purple-400 bg-purple-500/10 border-purple-500/40' };
    }
  };

  const getAssetClassBadge = (cls: GoldenAsset['asset_class']) => {
    switch (cls) {
      case 'VOICE_AI':
        return { label: 'VOICE AI & CONVERSATIONAL', color: 'text-purple-400 border-purple-500/40 bg-purple-500/10' };
      case 'NEO_CLOUD':
        return { label: 'NEO-CLOUD GPU CLUSTERS', color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' };
      case 'QUANTUM_COMPUTING':
        return { label: 'QUANTUM COMPUTING & QEC', color: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10' };
      case 'AI_INFRASTRUCTURE':
        return { label: 'AI HPC & CONNECTIVITY', color: 'text-amber-400 border-amber-500/40 bg-amber-500/10' };
      case 'AI_EQUITY':
      default:
        return { label: 'ENTERPRISE AI OPERATING SYSTEM', color: 'text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/10' };
    }
  };

  return (
    <div className="space-y-6 pb-12 font-mono">
      {/* Header Banner & Thesis */}
      <div className="bg-[#121212] border border-[#333] p-5 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#D4AF37]/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 bg-[#D4AF37] text-black font-mono font-bold text-[10px] uppercase tracking-wider">
                INSTITUTIONAL AI EQUITIES RADAR
              </span>
              <span className="px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 font-mono text-[10px]">
                SOUNDHOUND PEERS & AI PURE-PLAYS
              </span>
              <span className="px-2 py-0.5 bg-purple-500/10 text-purple-300 border border-purple-500/30 text-[10px]">
                VALUATION & SENTIMENT QUANT
              </span>
            </div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Cpu className="w-5 h-5 text-[#D4AF37]" />
              <span>GOLDEN ASSETS GERMS (WALL STREET & SILICON VALLEY EXPANSION)</span>
            </h2>
            <p className="text-xs text-gray-400 mt-1 max-w-3xl leading-relaxed">
              Vetted institutional-grade AI equities comparable to SoundHound ($SOUN), Neo-Cloud GPU infrastructure, voice intelligence, and quantum computing moonshots with proprietary patent moats, asymmetric upside targets, and verified smart-money sentiment.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full lg:w-auto text-[11px] tabular-nums">
            <div className="bg-black/60 border border-[#262626] p-2.5 min-w-0">
              <span className="text-gray-500 block text-[9px] truncate">TOTAL EV TRACKED</span>
              <span className="text-[#D4AF37] font-bold text-sm">$174.5B</span>
            </div>
            <div className="bg-black/60 border border-[#262626] p-2.5 min-w-0">
              <span className="text-gray-500 block text-[9px] truncate">AVG UPSIDE</span>
              <span className="text-[#00FF41] font-bold text-sm">+107.4%</span>
            </div>
            <div className="bg-black/60 border border-[#262626] p-2.5 min-w-0">
              <span className="text-gray-500 block text-[9px] truncate">INST. SENTIMENT</span>
              <span className="text-white font-bold text-sm">90.8 / 100</span>
            </div>
            <div className="bg-black/60 border border-[#262626] p-2.5 min-w-0">
              <span className="text-gray-500 block text-[9px] truncate">AVG MARGIN</span>
              <span className="text-cyan-400 font-bold text-sm">63.6%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Finnhub Live Equities Provenance Bar */}
      <div
        data-testid="finnhub-equities-provenance"
        className="bg-[#0B0D10] border border-[#232A35] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              finnhubConfigured && Object.keys(liveQuotes).length > 0
                ? 'text-emerald-400 font-semibold'
                : 'text-amber-400 font-semibold'
            }
          >
            {finnhubConfigured && Object.keys(liveQuotes).length > 0
              ? `Finnhub Live Quotes Active (${Object.keys(liveQuotes).length}/${assets.length} tickers)`
              : 'Static Reference Mode · Set FINNHUB_API_KEY in server secrets for live equity quotes'}
          </span>
          {quotesFetchedAt && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">Checked {quotesFetchedAt.slice(11, 19)} UTC</span>
            </>
          )}
          {quotesNotice && !finnhubConfigured && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">{quotesNotice}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={fetchLiveEquityQuotes}
          disabled={isLoadingQuotes}
          className="px-3 py-1 bg-[#13171D] hover:bg-[#1A2029] text-[#D4AF37] border border-[#2E3746] text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isLoadingQuotes ? 'animate-spin' : ''}`} />
          <span>{isLoadingQuotes ? 'Syncing Finnhub...' : 'Refresh Live Quotes'}</span>
        </button>
      </div>

      {/* Peer Comparison Matrix Table (SoundHound AI & Tech Comps) */}
      <div className="bg-[#121212] border border-[#333] shadow-md overflow-hidden">
        <div className="p-3 bg-[#181818] border-b border-[#262626] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-bold text-white uppercase tracking-wider">
              SoundHound AI ($SOUN) & Top Tech Pure-Play Valuation Matrix
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowPeerMatrix(!showPeerMatrix)}
            className="text-[10px] text-[#D4AF37] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>{showPeerMatrix ? 'Collapse Table' : 'Expand Table'}</span>
          </button>
        </div>

        {showPeerMatrix && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-black/70 text-gray-400 border-b border-[#262626] text-[10px] uppercase">
                  <th className="py-2.5 px-3">Asset / Ticker</th>
                  <th className="py-2.5 px-3">Domain Focus</th>
                  <th className="py-2.5 px-3">Price</th>
                  <th className="py-2.5 px-3">Market Cap</th>
                  <th className="py-2.5 px-3">YoY Rev Growth</th>
                  <th className="py-2.5 px-3">Trailing P/E</th>
                  <th className="py-2.5 px-3">Forward P/E</th>
                  <th className="py-2.5 px-3">Inst. Sentiment</th>
                  <th className="py-2.5 px-3">Bull Target</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222]">
                {assets.map((item) => {
                  const isSoun = item.ticker === 'SOUN';
                  const sentiment = getSentimentBadge(item.institutional_flow_trend);
                  return (
                    <tr 
                      key={item.id} 
                      className={`hover:bg-[#1A1A1A] transition-colors ${
                        isSoun ? 'bg-[#D4AF37]/5 border-l-2 border-[#D4AF37]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isSoun ? 'text-[#D4AF37]' : 'text-white'}`}>
                            ${item.ticker}
                          </span>
                          {isSoun && (
                            <span className="px-1.5 py-0.2 bg-[#D4AF37] text-black text-[8px] font-bold">
                              BENCHMARK
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-500 block truncate max-w-[130px]">
                          {item.asset_name}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[10px] text-gray-300">
                        {item.asset_class ? String(item.asset_class).replace('_', ' ') : 'ASSET'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-white tabular-nums">
                        <div>${item.current_price.toFixed(2)}</div>
                        {liveQuotes[item.ticker.toUpperCase()] ? (
                          <div
                            className={`text-[9px] font-normal ${
                              liveQuotes[item.ticker.toUpperCase()].changePct >= 0
                                ? 'text-emerald-400'
                                : 'text-red-400'
                            }`}
                          >
                            {liveQuotes[item.ticker.toUpperCase()].changePct >= 0 ? '+' : ''}
                            {liveQuotes[item.ticker.toUpperCase()].changePct.toFixed(2)}% Finnhub
                          </div>
                        ) : (
                          <div className="text-[9px] font-normal text-slate-500">Ref. Snapshot</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-gray-300">
                        ${item.market_cap_billions}B
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#00FF41]">
                        +{item.revenue_growth_yoy_pct}%
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-gray-300">
                        {typeof item.pe_ratio === 'number' ? `${item.pe_ratio}x` : item.pe_ratio}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-cyan-400 text-[11px]">
                        {typeof item.forward_pe === 'number' ? `${item.forward_pe}x` : item.forward_pe}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-white">{item.institutional_sentiment_score}/100</span>
                          <span className={`px-1.5 py-0.2 text-[8px] font-bold border ${sentiment.color}`}>
                            {sentiment.label}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#00FF41]">
                        ${item.target_price_bull.toFixed(2)}
                        <span className="text-[9px] text-gray-500 ml-1">
                          (+{item.asymmetric_upside_pct}%)
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            haptic.playTerminalBlip('click');
                            setSelectedAssetModal(item);
                          }}
                          className="px-2 py-1 bg-[#222] hover:bg-[#D4AF37] text-gray-300 hover:text-black text-[9px] font-bold border border-[#444] transition-all cursor-pointer"
                        >
                          DOSSIER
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

      {/* Filter & Search Bar */}
      <div className="bg-[#121212] border border-[#333] p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ticker ($SOUN, $PLTR, $NBIS, $IONQ, $APLD, $AI, $BBAI, $ALAB), name, or core catalyst..."
            className="w-full pl-9 pr-3 py-1.5 bg-black border border-[#333] text-xs text-white focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setOnlySoundhoundPeers(!onlySoundhoundPeers);
            }}
            className={`px-2.5 py-1 border transition-all flex items-center gap-1 uppercase ${
              onlySoundhoundPeers
                ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                : 'bg-black text-gray-400 border-[#333] hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>SoundHound Peers Only</span>
          </button>

          <span className="text-gray-500 flex items-center gap-1 ml-1">
            <Filter className="w-3 h-3" /> SECTOR:
          </span>
          {['ALL', 'VOICE_AI', 'AI_EQUITY', 'NEO_CLOUD', 'QUANTUM_COMPUTING', 'AI_INFRASTRUCTURE'].map((cat) => (
            <button
              key={cat}
              onClick={() => {
                haptic.playTerminalBlip('click');
                setSelectedAssetClass(cat);
              }}
              className={`px-2.5 py-1 border whitespace-nowrap uppercase transition-colors ${
                selectedAssetClass === cat
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'bg-black text-gray-400 border-[#222] hover:text-white'
              }`}
            >
              {cat ? String(cat).replace('_', ' ') : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Asset Cards Stream */}
      <div className="space-y-4">
        {filteredAssets.map((asset) => {
          const classBadge = getAssetClassBadge(asset.asset_class);
          const sentimentBadge = getSentimentBadge(asset.institutional_flow_trend);
          return (
            <div
              key={asset.id}
              className="bg-[#121212] border border-[#333] hover:border-[#D4AF37]/80 transition-all shadow-md"
            >
              {/* Top Banner Header */}
              <div className="p-4 border-b border-[#222] bg-[#161616] flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-black border border-[#D4AF37]/60 flex items-center justify-center font-bold text-sm text-[#D4AF37]">
                    ${asset.ticker}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white tracking-tight">{asset.asset_name}</h3>
                      <span className="text-[10px] text-gray-400">({asset.exchange}: {asset.ticker})</span>
                      <span className={`px-2 py-0.2 text-[9px] font-bold border uppercase ${getRatingBadge(asset.analyst_rating)}`}>
                        {asset.analyst_rating ? String(asset.analyst_rating).replace('_', ' ') : 'BUY'}
                      </span>
                      {asset.ticker === 'SOUN' && (
                        <span className="px-1.5 py-0.2 bg-[#D4AF37] text-black text-[8px] font-bold">
                          BENCHMARK ASSET
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className={`px-1.5 py-0.2 text-[8px] font-bold border ${classBadge.color}`}>
                        {classBadge.label}
                      </span>
                      <span className="text-[10px] text-gray-500">
                        AUDIT SCORE: <strong className="text-[#00FF41]">{asset.audit_score}/100</strong>
                      </span>
                      {asset.soundhound_similarity_thesis && (
                        <span className="text-[9px] text-[#D4AF37]/90 bg-[#D4AF37]/10 px-1.5 py-0.2 border border-[#D4AF37]/30">
                          {asset.soundhound_similarity_thesis}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right">
                  <div>
                    <span className="text-[9px] text-gray-500 block">CURRENT PRICE</span>
                    <span className="text-lg font-bold text-white">${asset.current_price.toFixed(2)}</span>
                  </div>
                  <div className="border-l border-[#333] pl-4">
                    <span className="text-[9px] text-gray-500 block">ASYMMETRIC TARGET (BULL)</span>
                    <span className="text-lg font-bold text-[#00FF41] flex items-center gap-1 justify-end">
                      ${asset.target_price_bull.toFixed(2)}
                      <span className="text-[10px] bg-[#00FF41]/10 px-1 py-0.2 border border-[#00FF41]/30">
                        +{asset.asymmetric_upside_pct}%
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Core Content Grid: 3 Rich Columns */}
              <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                {/* Column 1: Qualitative Thesis & Moat */}
                <div className="space-y-3 bg-black/40 p-3 border border-[#222]">
                  <div className="flex items-center gap-1.5 text-[#D4AF37] font-bold text-[11px]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>QUALITATIVE THESIS & MOAT</span>
                  </div>
                  <p className="text-gray-300 text-[11px] leading-relaxed">
                    {asset.QUALITATIVE_ANALYSIS.core_thesis}
                  </p>
                  <div className="border-t border-[#262626] pt-2">
                    <span className="text-gray-500 text-[10px] block mb-1">PROPRIETARY MOAT & IP:</span>
                    <p className="text-gray-400 text-[10px] leading-relaxed">
                      {asset.QUALITATIVE_ANALYSIS.moat_and_patents}
                    </p>
                  </div>
                  <div className="border-t border-[#262626] pt-2">
                    <span className="text-gray-500 text-[10px] block mb-1">FLAGSHIP CUSTOMERS:</span>
                    <div className="space-y-1">
                      {asset.QUALITATIVE_ANALYSIS.enterprise_customers.map((c, i) => (
                        <div key={i} className="text-[10px] text-gray-300 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00FF41]" />
                          <span>{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Column 2: Secondary Quantitative Analysis (P/E, Valuation & Institutional Sentiment) */}
                <div className="space-y-3 bg-black/40 p-3 border border-[#222]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[#00FF41] font-bold text-[11px]">
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>QUANTITATIVE VALUATION & SENTIMENT</span>
                    </div>
                    <span className={`px-1.5 py-0.2 text-[8px] font-bold border ${sentimentBadge.color}`}>
                      {sentimentBadge.label}
                    </span>
                  </div>

                  {/* Valuation & P/E Grid */}
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="bg-[#121212] p-2 border border-[#262626]">
                      <span className="text-gray-500 block text-[9px]">TRAILING P/E</span>
                      <span className="font-bold text-white text-xs">
                        {typeof asset.pe_ratio === 'number' ? `${asset.pe_ratio}x` : asset.pe_ratio}
                      </span>
                    </div>
                    <div className="bg-[#121212] p-2 border border-[#262626]">
                      <span className="text-gray-500 block text-[9px]">FORWARD P/E</span>
                      <span className="font-bold text-cyan-400 text-xs">
                        {typeof asset.forward_pe === 'number' ? `${asset.forward_pe}x` : asset.forward_pe}
                      </span>
                    </div>
                    <div className="bg-[#121212] p-2 border border-[#262626]">
                      <span className="text-gray-500 block text-[9px]">MARKET CAP / REVENUE</span>
                      <span className="font-bold text-white text-xs">${asset.market_cap_billions}B / ${asset.ttm_revenue_millions}M</span>
                    </div>
                    <div className="bg-[#121212] p-2 border border-[#262626]">
                      <span className="text-gray-500 block text-[9px]">YOY REV GROWTH</span>
                      <span className="font-bold text-[#00FF41] text-xs">+{asset.revenue_growth_yoy_pct}%</span>
                    </div>
                  </div>

                  {/* Institutional Sentiment Score Gauge */}
                  <div className="border-t border-[#262626] pt-2">
                    <div className="flex items-center justify-between text-[10px] mb-1">
                      <span className="text-gray-400 flex items-center gap-1">
                        <Activity className="w-3 h-3 text-[#D4AF37]" />
                        <span>INSTITUTIONAL SENTIMENT SCORE:</span>
                      </span>
                      <span className="font-bold text-white">{asset.institutional_sentiment_score} / 100</span>
                    </div>
                    <div className="w-full bg-black h-2 border border-[#333] overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-500 via-[#00FF41] to-cyan-400"
                        style={{ width: `${asset.institutional_sentiment_score}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[8px] text-gray-500 mt-1">
                      <span>FLOAT: {asset.institution_ownership_pct}% HELD</span>
                      <span>SHORT FLOAT: {asset.short_interest_pct}%</span>
                    </div>
                  </div>

                  <div className="border-t border-[#262626] pt-2">
                    <span className="text-gray-500 text-[10px] block mb-1">SMART MONEY INFLOW SIGNALS:</span>
                    <div className="space-y-1">
                      {asset.QUANTITATIVE_ANALYSIS.smart_money_signals.slice(0, 2).map((s, i) => (
                        <div key={i} className="text-[10px] text-gray-300 flex items-start gap-1">
                          <CheckCircle2 className="w-3 h-3 text-[#00FF41] mt-0.5 shrink-0" />
                          <span>{s}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Column 3: Action Plan, Sizing & Price Targets */}
                <div className="space-y-3 bg-black/40 p-3 border border-[#222] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px]">
                      <Target className="w-3.5 h-3.5" />
                      <span>ASYMMETRIC EXECUTION PLAN</span>
                    </div>

                    <div className="space-y-2 mt-2 text-[10px]">
                      <div className="flex justify-between items-center bg-[#141414] p-2 border border-[#262626]">
                        <span className="text-gray-400">RECOMMENDED ENTRY:</span>
                        <span className="font-bold text-[#D4AF37]">{asset.ACTION_PLAN.recommended_entry_zone}</span>
                      </div>
                      <div className="flex justify-between items-center bg-[#141414] p-2 border border-[#262626]">
                        <span className="text-gray-400">STAGE 1 TARGET (BASE):</span>
                        <span className="font-bold text-[#00FF41]">${asset.ACTION_PLAN.take_profit_stage_1.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center bg-[#141414] p-2 border border-[#262626]">
                        <span className="text-gray-400">STAGE 2 TARGET (BULL):</span>
                        <span className="font-bold text-[#00FF41]">${asset.ACTION_PLAN.take_profit_stage_2.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center bg-[#141414] p-2 border border-[#262626]">
                        <span className="text-gray-400">STOP LOSS LEVEL:</span>
                        <span className="font-bold text-red-400">${asset.ACTION_PLAN.stop_loss_level.toFixed(2)}</span>
                      </div>
                    </div>

                    <div className="mt-3 text-[10px] text-gray-400">
                      <span className="text-gray-500 block mb-0.5">POSITION SIZING RECOMMENDATION:</span>
                      <p className="text-gray-300">{asset.ECONOMIC_REASONING.position_sizing}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      haptic.playTerminalBlip('click');
                      setSelectedAssetModal(asset);
                    }}
                    className="w-full mt-3 py-2 bg-[#1A1A1A] hover:bg-[#D4AF37] text-[#D4AF37] hover:text-black font-bold border border-[#D4AF37]/50 hover:border-[#D4AF37] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <span>VIEW FULL INSTITUTIONAL DOSSIER</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Dossier Modal */}
      {selectedAssetModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl font-mono text-xs">
            <div className="p-4 border-b border-[#333] flex items-center justify-between bg-[#1A1A1A]">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-bold text-white text-sm">
                  INSTITUTIONAL RESEARCH: {selectedAssetModal.asset_name} (${selectedAssetModal.ticker})
                </h3>
              </div>
              <button
                onClick={() => setSelectedAssetModal(null)}
                className="p-1 text-gray-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-gray-300">
              <div className="bg-black p-3 border border-[#262626]">
                <h4 className="text-[#D4AF37] font-bold text-xs mb-1">CORE INVESTMENT THESIS</h4>
                <p className="leading-relaxed text-gray-300">{selectedAssetModal.QUALITATIVE_ANALYSIS.core_thesis}</p>
              </div>

              {/* Valuation and Multiples Grid in Modal */}
              <div className="bg-black p-3 border border-[#262626]">
                <h4 className="text-purple-400 font-bold text-xs mb-2">QUANTITATIVE VALUATION MULTIPLES & BENCHMARKING</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="bg-[#141414] p-2 border border-[#2A2A2A]">
                    <span className="text-gray-500 block text-[9px]">TRAILING P/E:</span>
                    <span className="text-white font-bold">{selectedAssetModal.QUANTITATIVE_ANALYSIS.valuation_multiples.trailing_pe}</span>
                  </div>
                  <div className="bg-[#141414] p-2 border border-[#2A2A2A]">
                    <span className="text-gray-500 block text-[9px]">FORWARD P/E:</span>
                    <span className="text-cyan-400 font-bold">{selectedAssetModal.QUANTITATIVE_ANALYSIS.valuation_multiples.forward_pe}</span>
                  </div>
                  <div className="bg-[#141414] p-2 border border-[#2A2A2A]">
                    <span className="text-gray-500 block text-[9px]">EV / SALES:</span>
                    <span className="text-white font-bold">{selectedAssetModal.QUANTITATIVE_ANALYSIS.valuation_multiples.ev_sales}</span>
                  </div>
                  <div className="bg-[#141414] p-2 border border-[#2A2A2A]">
                    <span className="text-gray-500 block text-[9px]">PEG RATIO:</span>
                    <span className="text-[#00FF41] font-bold">{selectedAssetModal.QUANTITATIVE_ANALYSIS.valuation_multiples.peg_ratio}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-black p-3 border border-[#262626]">
                  <h4 className="text-[#00FF41] font-bold text-xs mb-1.5">60-DAY UPCOMING CATALYSTS</h4>
                  <ul className="space-y-1 text-[11px] list-disc list-inside text-gray-300">
                    {selectedAssetModal.QUALITATIVE_ANALYSIS.upcoming_catalysts_60_days.map((cat, i) => (
                      <li key={i}>{cat}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-black p-3 border border-[#262626]">
                  <h4 className="text-cyan-400 font-bold text-xs mb-1.5">BALANCE SHEET & FINANCIAL HEALTH</h4>
                  <div className="space-y-1 text-[11px]">
                    <div>Cash & Equivalents: <strong className="text-white">${selectedAssetModal.QUANTITATIVE_ANALYSIS.financial_health.cash_and_equivalents_millions}M</strong></div>
                    <div>Debt: <strong className="text-white">${selectedAssetModal.QUANTITATIVE_ANALYSIS.financial_health.debt_millions}M</strong></div>
                    <div>Runway: <strong className="text-[#00FF41]">{selectedAssetModal.QUANTITATIVE_ANALYSIS.financial_health.runway_months}</strong></div>
                    <div>FCF Status: <strong className="text-white">{selectedAssetModal.QUANTITATIVE_ANALYSIS.financial_health.fcf_status}</strong></div>
                  </div>
                </div>
              </div>

              <div className="bg-black p-3 border border-[#262626]">
                <h4 className="text-amber-400 font-bold text-xs mb-1">WALL STREET SENTIMENT & VALUATION MODEL</h4>
                <p className="leading-relaxed text-gray-300">{selectedAssetModal.QUALITATIVE_ANALYSIS.wall_street_sentiment}</p>
                <div className="mt-2 text-red-400 text-[10px]">
                  <strong>KEY RISKS: </strong> {selectedAssetModal.QUALITATIVE_ANALYSIS.key_risks}
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-[#333] bg-[#161616] flex justify-end">
              <button
                onClick={() => setSelectedAssetModal(null)}
                className="px-4 py-1.5 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold font-mono cursor-pointer"
              >
                CLOSE DOSSIER
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
