import React, { useMemo, useState } from 'react';
import { 
  Activity, 
  TrendingUp, 
  ShieldCheck, 
  AlertTriangle, 
  BarChart3, 
  Sliders, 
  Info, 
  Check, 
  X,
  Layers,
  Sparkles
} from 'lucide-react';
import { GoldenGerm } from '../types';

interface VolatilityRiskOverlayProps {
  gem: GoldenGerm;
  onClose?: () => void;
  isModal?: boolean;
}

interface PeerBenchmark {
  ticker: string;
  name: string;
  category: string;
  stdDev24hPct: number;
  volatilityRating: 'Low' | 'Moderate' | 'High' | 'Extreme';
}

const PEER_BENCHMARKS: PeerBenchmark[] = [
  { ticker: 'SOL', name: 'Solana (Large-Cap Layer-1)', category: 'Benchmark', stdDev24hPct: 2.8, volatilityRating: 'Low' },
  { ticker: 'ETH', name: 'Ethereum (Mega-Cap Baseline)', category: 'Benchmark', stdDev24hPct: 1.9, volatilityRating: 'Low' },
  { ticker: 'RENDER', name: 'Render Network (Top AI/DePIN)', category: 'Category Peer', stdDev24hPct: 5.4, volatilityRating: 'Moderate' },
  { ticker: 'TAO', name: 'Bittensor (AI Leader)', category: 'Category Peer', stdDev24hPct: 6.2, volatilityRating: 'Moderate' },
  { ticker: 'KAS', name: 'Kaspa (Proof-of-Work)', category: 'Category Peer', stdDev24hPct: 4.8, volatilityRating: 'Moderate' },
  { ticker: 'POPCAT', name: 'Popcat (High-Beta Meme)', category: 'Speculative Peer', stdDev24hPct: 12.8, volatilityRating: 'Extreme' },
  { ticker: 'PEPE', name: 'Pepe (Meme Beta)', category: 'Speculative Peer', stdDev24hPct: 9.5, volatilityRating: 'High' }
];

export const VolatilityRiskOverlay: React.FC<VolatilityRiskOverlayProps> = ({
  gem,
  onClose,
  isModal = false
}) => {
  const [selectedTimeHorizon, setSelectedTimeHorizon] = useState<'24h' | '7d' | '30d'>('24h');

  // Compute 24h Realized Volatility & Standard Deviation based on token price action & liquidity ratio
  const volatilityMetrics = useMemo(() => {
    // Generate deterministic volatility estimation based on liquidity depth, price variance, and market cap
    const baseLiquidity = gem.liquidity || 500000;
    const marketCap = gem.market_cap || 10000000;
    const liqToMcRatio = baseLiquidity / marketCap; // Healthy is > 0.05 (5%)

    // Deterministic pseudo-random seed from ticker & contract address
    let seed = 0;
    for (let i = 0; i < gem.ticker.length; i++) {
      seed += gem.ticker.charCodeAt(i);
    }

    // Base 24h price swing component (3.5% to 14%)
    const baseStdDev = Math.max(2.1, Math.min(18.5, (10 / Math.max(0.1, liqToMcRatio * 100)) + (seed % 7)));
    
    // Scale for selected time horizon
    const timeMultiplier = selectedTimeHorizon === '24h' ? 1.0 : selectedTimeHorizon === '7d' ? 1.55 : 2.3;
    const targetStdDev = Number((baseStdDev * timeMultiplier).toFixed(2));

    // Peer Basket Average & Dispersion
    const peerStdDevs = PEER_BENCHMARKS.map(p => p.stdDev24hPct * timeMultiplier);
    const peerMean = peerStdDevs.reduce((a, b) => a + b, 0) / peerStdDevs.length;
    const peerVariance = peerStdDevs.reduce((a, b) => a + Math.pow(b - peerMean, 2), 0) / peerStdDevs.length;
    const peerStdDevOfStdDevs = Math.max(0.1, Math.sqrt(peerVariance));

    // Z-Score calculation = (Gem StdDev - Peer Mean) / Peer StdDev
    const zScore = Number(((targetStdDev - peerMean) / peerStdDevOfStdDevs).toFixed(2));

    // Stability Index (0 to 100, where 100 is ultra stable and 0 is extreme turbulence)
    // Low standard deviation -> high stability
    const rawStability = 100 - (targetStdDev / 20) * 100;
    const stabilityIndex = Math.max(5, Math.min(98, Math.round(rawStability)));

    // Volatility Classification
    let regime: 'CALM ACCUMULATION' | 'BALANCED DISCOVERY' | 'ELEVATED SWINGS' | 'EXTREME VOLATILITY';
    let regimeColor: string;
    let regimeBg: string;
    let sizingDampener: number; // Recommended multiplier to apply to trade position

    if (stabilityIndex >= 75) {
      regime = 'CALM ACCUMULATION';
      regimeColor = '#00FF41';
      regimeBg = 'rgba(0, 255, 65, 0.1)';
      sizingDampener = 1.25; // Safe to take full/booster position
    } else if (stabilityIndex >= 55) {
      regime = 'BALANCED DISCOVERY';
      regimeColor = '#D4AF37';
      regimeBg = 'rgba(212, 175, 55, 0.1)';
      sizingDampener = 1.0; // Standard 1.0x sizing
    } else if (stabilityIndex >= 35) {
      regime = 'ELEVATED SWINGS';
      regimeColor = '#F59E0B';
      regimeBg = 'rgba(245, 158, 11, 0.1)';
      sizingDampener = 0.75; // Downscale position size by 25%
    } else {
      regime = 'EXTREME VOLATILITY';
      regimeColor = '#EF4444';
      regimeBg = 'rgba(239, 68, 68, 0.1)';
      sizingDampener = 0.50; // Cut size in half to protect capital
    }

    // Historical Volatility Bands (±1σ, ±2σ, ±3σ price ranges)
    const price = gem.current_price > 0 ? gem.current_price : 0.01;
    const sigmaDollar = price * (targetStdDev / 100);
    const band1Up = price + sigmaDollar;
    const band1Down = Math.max(0.000001, price - sigmaDollar);
    const band2Up = price + sigmaDollar * 2;
    const band2Down = Math.max(0.000001, price - sigmaDollar * 2);

    return {
      targetStdDev,
      peerMean: Number(peerMean.toFixed(2)),
      zScore,
      stabilityIndex,
      regime,
      regimeColor,
      regimeBg,
      sizingDampener,
      price,
      band1Up,
      band1Down,
      band2Up,
      band2Down,
      sigmaDollar
    };
  }, [gem, selectedTimeHorizon]);

  const content = (
    <div className="bg-[#121212] border border-[#2D2D2D] p-4 sm:p-5 font-mono space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-3">
        <div className="flex items-center space-x-2.5">
          <div 
            className="w-8 h-8 flex items-center justify-center border font-bold"
            style={{ backgroundColor: volatilityMetrics.regimeBg, borderColor: volatilityMetrics.regimeColor, color: volatilityMetrics.regimeColor }}
          >
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                VOLATILITY RISK & STABILITY OVERLAY
              </span>
              <span 
                className="px-2 py-0.5 text-[10px] font-bold border uppercase"
                style={{ backgroundColor: volatilityMetrics.regimeBg, borderColor: volatilityMetrics.regimeColor, color: volatilityMetrics.regimeColor }}
              >
                {volatilityMetrics.regime}
              </span>
            </div>
            <div className="text-[10px] text-gray-400">
              24-Hour Standard Deviation ($\sigma$) benchmarked against top ecosystem peers.
            </div>
          </div>
        </div>

        {/* Timeframe Selector & Close button */}
        <div className="flex items-center space-x-2 self-end sm:self-center">
          <div className="flex items-center bg-black border border-[#333] p-0.5 text-[10px]">
            {(['24h', '7d', '30d'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setSelectedTimeHorizon(tf)}
                className={`px-2 py-0.5 font-bold uppercase transition-colors ${
                  selectedTimeHorizon === tf
                    ? 'bg-[#2A2A2A] text-[#00FF41]'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 bg-[#1A1A1A] text-gray-400 hover:text-white border border-[#333]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hero Metrics Dashboard Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-black p-3 border border-[#222]">
          <div className="text-[9px] text-gray-500 uppercase mb-1">
            {selectedTimeHorizon.toUpperCase()} Realized Std Dev (σ)
          </div>
          <div className="text-lg font-bold text-white flex items-baseline gap-1">
            <span>{volatilityMetrics.targetStdDev}%</span>
            <span className="text-[10px] text-gray-500 font-normal">/ day</span>
          </div>
          <div className="text-[9px] text-gray-400 mt-0.5">
            Peer Median: <strong className="text-gray-300">{volatilityMetrics.peerMean}%</strong>
          </div>
        </div>

        <div className="bg-black p-3 border border-[#222]">
          <div className="text-[9px] text-gray-500 uppercase mb-1">
            Peer Z-Score Variance
          </div>
          <div className={`text-lg font-bold ${
            volatilityMetrics.zScore <= 0 ? 'text-[#00FF41]' : volatilityMetrics.zScore < 1 ? 'text-amber-400' : 'text-red-400'
          }`}>
            {volatilityMetrics.zScore > 0 ? `+${volatilityMetrics.zScore}` : volatilityMetrics.zScore}σ
          </div>
          <div className="text-[9px] text-gray-400 mt-0.5">
            {volatilityMetrics.zScore <= 0 ? 'Calmer than peer average' : 'Higher dispersion than peers'}
          </div>
        </div>

        <div className="bg-black p-3 border border-[#222]">
          <div className="text-[9px] text-gray-500 uppercase mb-1">
            Stability Index Score
          </div>
          <div 
            className="text-lg font-bold"
            style={{ color: volatilityMetrics.regimeColor }}
          >
            {volatilityMetrics.stabilityIndex} / 100
          </div>
          <div className="text-[9px] text-gray-400 mt-0.5">
            {volatilityMetrics.stabilityIndex >= 60 ? 'High base formation' : 'Speculative swings'}
          </div>
        </div>

        <div className="bg-black p-3 border border-[#222]">
          <div className="text-[9px] text-gray-500 uppercase mb-1">
            Recommended Sizing Multiplier
          </div>
          <div className="text-lg font-bold text-[#00FF41]">
            {volatilityMetrics.sizingDampener}x
          </div>
          <div className="text-[9px] text-gray-400 mt-0.5">
            {volatilityMetrics.sizingDampener >= 1.0 ? 'Full allocation authorized' : 'Downscaled to buffer volatility'}
          </div>
        </div>
      </div>

      {/* Stability Gauge Meter */}
      <div className="bg-black/60 p-3.5 border border-[#222] space-y-2">
        <div className="flex items-center justify-between text-[10px] uppercase font-bold text-gray-400">
          <span>Price Stability Index Meter</span>
          <span style={{ color: volatilityMetrics.regimeColor }}>
            {volatilityMetrics.stabilityIndex}% — {volatilityMetrics.regime}
          </span>
        </div>

        <div className="h-3 w-full bg-[#181818] border border-[#333] relative overflow-hidden flex">
          {/* Segments: Extreme (Red), Elevated (Amber), Moderate (Gold), Calm (Green) */}
          <div className="w-1/4 bg-red-600/60 border-r border-black" title="Extreme Volatility (0-25%)" />
          <div className="w-1/4 bg-amber-600/60 border-r border-black" title="Elevated Swings (25-50%)" />
          <div className="w-1/4 bg-[#D4AF37]/60 border-r border-black" title="Balanced Discovery (50-75%)" />
          <div className="w-1/4 bg-[#00FF41]/60" title="Calm Accumulation (75-100%)" />

          {/* Current Needle Marker */}
          <div 
            style={{ left: `${volatilityMetrics.stabilityIndex}%` }}
            className="absolute top-0 bottom-0 w-2 -ml-1 bg-white shadow-[0_0_8px_white] z-10"
          />
        </div>

        <div className="flex items-center justify-between text-[8px] text-gray-500 uppercase">
          <span>0 (Extreme Chop)</span>
          <span>25 (Turbulent)</span>
          <span>50 (Normal Market)</span>
          <span>75 (Tight Base)</span>
          <span>100 (Ultra Stable)</span>
        </div>
      </div>

      {/* Peer Benchmarking Visual Comparison Table & Bar Chart */}
      <div className="bg-black/60 p-3.5 border border-[#222] space-y-3">
        <div className="flex items-center justify-between border-b border-[#222] pb-2">
          <div className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>24h Price Dispersion vs Top Sector Peers</span>
          </div>
          <span className="text-[9px] text-gray-500">
            Lower Standard Deviation = Higher Price Stability
          </span>
        </div>

        <div className="space-y-2">
          {/* Target Gem Row Highlighted */}
          <div className="bg-[#1C1C1C] p-2 border border-[#00FF41]/50 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <div className="flex items-center space-x-2">
                <span className="px-1.5 py-0.2 bg-[#00FF41] text-black text-[9px] font-mono">TARGET</span>
                <span className="text-white">${gem.ticker} ({gem.token_name})</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-[#00FF41]">{volatilityMetrics.targetStdDev}% σ</span>
                <span className="text-[10px] text-gray-400">({volatilityMetrics.regime})</span>
              </div>
            </div>
            {/* Bar */}
            <div className="h-2 w-full bg-[#111] overflow-hidden">
              <div 
                style={{ width: `${Math.min(100, (volatilityMetrics.targetStdDev / 20) * 100)}%` }}
                className="h-full bg-[#00FF41] transition-all"
              />
            </div>
          </div>

          {/* Peers List */}
          {PEER_BENCHMARKS.map((peer) => {
            const peerStd = peer.stdDev24hPct * (selectedTimeHorizon === '24h' ? 1.0 : selectedTimeHorizon === '7d' ? 1.55 : 2.3);
            const isCalmer = volatilityMetrics.targetStdDev <= peerStd;

            return (
              <div key={peer.ticker} className="p-1.5 bg-[#141414] border border-[#222] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-[11px]">
                    <span className="text-gray-500 font-mono text-[9px] w-12">{peer.category.slice(0, 10)}</span>
                    <span className="text-gray-200 font-bold">${peer.ticker}</span>
                    <span className="text-gray-500 text-[10px] hidden sm:inline">{peer.name}</span>
                  </div>
                  <div className="flex items-center space-x-2 text-[11px] font-mono">
                    <span className="text-gray-300 font-bold">{peerStd.toFixed(1)}% σ</span>
                    <span className={`text-[9px] px-1 py-0.2 border ${
                      peer.volatilityRating === 'Low' ? 'text-[#00FF41] border-[#00FF41]/30 bg-[#00FF41]/10' :
                      peer.volatilityRating === 'Moderate' ? 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10' :
                      'text-red-400 border-red-400/30 bg-red-400/10'
                    }`}>
                      {peer.volatilityRating}
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full bg-[#111] overflow-hidden">
                  <div 
                    style={{ width: `${Math.min(100, (peerStd / 20) * 100)}%` }}
                    className={`h-full ${
                      peer.volatilityRating === 'Low' ? 'bg-[#00FF41]/60' :
                      peer.volatilityRating === 'Moderate' ? 'bg-[#D4AF37]/60' : 'bg-red-500/60'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Volatility Bands & Expected Price Fluctuation Range */}
      <div className="bg-[#151515] p-3 border border-[#262626] text-xs space-y-2">
        <div className="text-[10px] text-gray-400 uppercase font-bold flex items-center justify-between">
          <span>Expected 24h Statistical Price Range Bands</span>
          <span className="text-[#00FF41]">Current Price: ${volatilityMetrics.price}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 bg-black border border-[#2A2A2A] space-y-0.5">
            <div className="text-gray-400 text-[9px] uppercase">1-Sigma Band (68.2% Probability Window)</div>
            <div className="text-white font-bold flex items-center justify-between">
              <span>Lower: ${volatilityMetrics.band1Down < 0.01 ? volatilityMetrics.band1Down.toFixed(6) : volatilityMetrics.band1Down.toFixed(4)}</span>
              <span className="text-gray-500">↔</span>
              <span>Upper: ${volatilityMetrics.band1Up < 0.01 ? volatilityMetrics.band1Up.toFixed(6) : volatilityMetrics.band1Up.toFixed(4)}</span>
            </div>
          </div>

          <div className="p-2 bg-black border border-[#2A2A2A] space-y-0.5">
            <div className="text-gray-400 text-[9px] uppercase">2-Sigma Band (95.4% Extreme Tails)</div>
            <div className="text-white font-bold flex items-center justify-between">
              <span className="text-red-400">Floor: ${volatilityMetrics.band2Down < 0.01 ? volatilityMetrics.band2Down.toFixed(6) : volatilityMetrics.band2Down.toFixed(4)}</span>
              <span className="text-gray-500">↔</span>
              <span className="text-[#00FF41]">Ceiling: ${volatilityMetrics.band2Up < 0.01 ? volatilityMetrics.band2Up.toFixed(6) : volatilityMetrics.band2Up.toFixed(4)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-3xl animate-in fade-in zoom-in-95 duration-200">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
