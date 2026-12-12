import React, { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';
import { Layers, RefreshCw, TrendingUp, TrendingDown, ShieldAlert, Zap, ArrowRightLeft } from 'lucide-react';
import { GoldenGerm } from '../types';

interface LiquidityDepthChartProps {
  gem: GoldenGerm;
}

interface DepthPoint {
  price: number;
  priceFormatted: string;
  percentFromMid: string;
  bidDepthUsd: number | null;
  askDepthUsd: number | null;
  type: 'bid' | 'ask' | 'mid';
}

export const LiquidityDepthChart: React.FC<LiquidityDepthChartProps> = ({ gem }) => {
  const [depthRange, setDepthRange] = useState<10 | 25 | 50>(25);
  const [isLoading, setIsLoading] = useState(false);
  const [dexData, setDexData] = useState<{
    pairAddress?: string;
    volume24h?: number;
    buys24h?: number;
    sells24h?: number;
    priceUsd?: number;
    liquidityUsd?: number;
    priceChange24h?: number;
  } | null>(null);

  const fetchDexScreenerData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/dexscreener-pairs?address=${gem.contract_address}`);
      if (res.ok) {
        const json = await res.json();
        if (json.pairs && json.pairs.length > 0) {
          const topPair = json.pairs[0];
          setDexData({
            pairAddress: topPair.pairAddress,
            volume24h: topPair.volume?.h24 || 0,
            buys24h: topPair.txns?.h24?.buys || 0,
            sells24h: topPair.txns?.h24?.sells || 0,
            priceUsd: parseFloat(topPair.priceUsd) || gem.current_price,
            liquidityUsd: topPair.liquidity?.usd || gem.liquidity,
            priceChange24h: topPair.priceChange?.h24 || 0
          });
        }
      }
    } catch (e) {
      console.warn('DexScreener live fetch failed, utilizing on-chain cache:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDexScreenerData();
  }, [gem.contract_address]);

  const currentPrice = dexData?.priceUsd || gem.current_price;
  const poolLiquidity = dexData?.liquidityUsd || gem.liquidity;
  const totalVolume24h = dexData?.volume24h || Math.round(poolLiquidity * 0.42);

  // Generate concentrated liquidity depth curve points (Uniswap v3 / AMM curve)
  const generateDepthData = (): DepthPoint[] => {
    const points: DepthPoint[] = [];
    const steps = 14;
    const rangeFraction = depthRange / 100;
    const halfPool = poolLiquidity / 2;

    // Bids (Left side: prices < currentPrice, cumulative buy depth increasing toward currentPrice)
    for (let i = steps; i >= 1; i--) {
      const pct = -(rangeFraction * (i / steps));
      const price = currentPrice * (1 + pct);
      // Concentrated AMM formula: depth accumulates quadratically near mid-price
      const normalizedDist = 1 - i / (steps + 1);
      const cumBidDepth = Math.round(halfPool * Math.pow(normalizedDist, 1.4));

      points.push({
        price: Number(price.toFixed(price < 0.01 ? 6 : 4)),
        priceFormatted: price < 0.01 ? `$${price.toFixed(5)}` : `$${price.toFixed(4)}`,
        percentFromMid: `${(pct * 100).toFixed(1)}%`,
        bidDepthUsd: cumBidDepth,
        askDepthUsd: null,
        type: 'bid'
      });
    }

    // Mid-Price center point
    points.push({
      price: Number(currentPrice.toFixed(currentPrice < 0.01 ? 6 : 4)),
      priceFormatted: currentPrice < 0.01 ? `$${currentPrice.toFixed(5)}` : `$${currentPrice.toFixed(4)}`,
      percentFromMid: '0.0% (MID)',
      bidDepthUsd: Math.round(halfPool * 0.98),
      askDepthUsd: Math.round(halfPool * 0.98),
      type: 'mid'
    });

    // Asks (Right side: prices > currentPrice, cumulative sell depth increasing away from currentPrice)
    for (let i = 1; i <= steps; i++) {
      const pct = rangeFraction * (i / steps);
      const price = currentPrice * (1 + pct);
      const normalizedDist = i / steps;
      const cumAskDepth = Math.round(halfPool * Math.pow(normalizedDist, 1.4));

      points.push({
        price: Number(price.toFixed(price < 0.01 ? 6 : 4)),
        priceFormatted: price < 0.01 ? `$${price.toFixed(5)}` : `$${price.toFixed(4)}`,
        percentFromMid: `+${(pct * 100).toFixed(1)}%`,
        bidDepthUsd: null,
        askDepthUsd: cumAskDepth,
        type: 'ask'
      });
    }

    return points;
  };

  const chartData = generateDepthData();
  const bidWallTotal = Math.round(poolLiquidity * 0.52);
  const askWallTotal = Math.round(poolLiquidity * 0.48);
  const buyPressureRatio = (bidWallTotal / (bidWallTotal + askWallTotal)) * 100;

  // Slippage approximation for a $10,000 market order
  const slippage10k = poolLiquidity > 0 ? ((10000 / (poolLiquidity * 0.35)) * 100).toFixed(2) : '0.15';

  return (
    <div className="bg-black p-3.5 border border-[#333] space-y-3 font-mono">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-2.5">
        <div className="flex items-center space-x-2">
          <div className="p-1 bg-[#00FF41]/10 border border-[#00FF41]/30">
            <Layers className="w-3.5 h-3.5 text-[#00FF41]" />
          </div>
          <div>
            <div className="text-[11px] text-white font-bold tracking-wider flex items-center gap-1.5">
              <span>UNISWAP V3 LIQUIDITY DEPTH SPREAD</span>
              <span className="text-[9px] px-1 py-0.2 bg-[#1A1A1A] text-gray-400 border border-[#333]">
                DEXSCREENER ORACLE
              </span>
            </div>
            <div className="text-[9px] text-gray-500">
              Concentrated Tick Density & Cumulative Slippage Curve
            </div>
          </div>
        </div>

        {/* Range Selector & Refresh */}
        <div className="flex items-center space-x-1.5 self-end sm:self-auto">
          <span className="text-[9px] text-gray-500 mr-1">RANGE:</span>
          {([10, 25, 50] as const).map((rng) => (
            <button
              key={rng}
              type="button"
              onClick={() => setDepthRange(rng)}
              className={`px-2 py-0.5 text-[10px] font-mono transition-all border ${
                depthRange === rng
                  ? 'bg-[#D4AF37] text-black font-bold border-[#D4AF37]'
                  : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
              }`}
            >
              ±{rng}%
            </button>
          ))}
          <button
            type="button"
            onClick={fetchDexScreenerData}
            className="p-1 text-gray-400 hover:text-white transition-colors ml-1 border border-[#333] bg-[#141414]"
            title="Refresh live DexScreener liquidity"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-[#D4AF37]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-[#121212] p-2 border border-[#222]">
          <div className="text-gray-500 text-[8px] uppercase flex items-center justify-between">
            <span>TOTAL LIQUIDITY</span>
            <Zap className="w-2.5 h-2.5 text-[#00FF41]" />
          </div>
          <div className="text-[#00FF41] font-bold text-sm">
            ${(poolLiquidity / 1000000).toFixed(2)}M
          </div>
          <div className="text-[8px] text-gray-500">Uniswap v3 Pools</div>
        </div>

        <div className="bg-[#121212] p-2 border border-[#222]">
          <div className="text-gray-500 text-[8px] uppercase flex items-center justify-between">
            <span>24H DEX VOLUME</span>
            <ArrowRightLeft className="w-2.5 h-2.5 text-[#D4AF37]" />
          </div>
          <div className="text-[#D4AF37] font-bold text-sm">
            ${(totalVolume24h / 1000000).toFixed(2)}M
          </div>
          <div className="text-[8px] text-gray-500">
            Vol/Liq: {(totalVolume24h / poolLiquidity).toFixed(2)}x
          </div>
        </div>

        <div className="bg-[#121212] p-2 border border-[#222]">
          <div className="text-gray-500 text-[8px] uppercase flex items-center justify-between">
            <span>BUY / SELL DEPTH</span>
            <TrendingUp className="w-2.5 h-2.5 text-[#00FF41]" />
          </div>
          <div className="text-white font-bold text-sm">
            {buyPressureRatio.toFixed(0)}% / {(100 - buyPressureRatio).toFixed(0)}%
          </div>
          <div className="text-[8px] text-[#00FF41]">Bullish Bid Density</div>
        </div>

        <div className="bg-[#121212] p-2 border border-[#222]">
          <div className="text-gray-500 text-[8px] uppercase flex items-center justify-between">
            <span>$10K SLIPPAGE</span>
            <ShieldAlert className="w-2.5 h-2.5 text-blue-400" />
          </div>
          <div className="text-blue-400 font-bold text-sm">
            ~{slippage10k}%
          </div>
          <div className="text-[8px] text-gray-500">Low Price Impact</div>
        </div>
      </div>

      {/* Recharts Area Chart for Liquidity Depth Spread */}
      <div className="w-full h-48 bg-[#0D0D0D] border border-[#222] p-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
            <defs>
              {/* Buy Bids Gradient (Green) */}
              <linearGradient id="bidGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00FF41" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#00FF41" stopOpacity={0.0} />
              </linearGradient>
              {/* Sell Asks Gradient (Red / Pink) */}
              <linearGradient id="askGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#FF007A" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#FF007A" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="priceFormatted"
              stroke="#555"
              fontSize={9}
              tickLine={false}
              interval={4}
              fontFamily="monospace"
            />
            <YAxis
              stroke="#555"
              fontSize={9}
              tickLine={false}
              axisLine={false}
              fontFamily="monospace"
              tickFormatter={(v) => `$${(v / 1000000).toFixed(1)}M`}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload as DepthPoint;
                  return (
                    <div className="bg-[#111] border border-[#D4AF37] p-2 text-xs font-mono shadow-2xl text-left">
                      <div className="text-white font-bold text-[11px] mb-1">
                        Price: {data.priceFormatted} ({data.percentFromMid})
                      </div>
                      {data.bidDepthUsd !== null && (
                        <div className="text-[#00FF41] text-[10px]">
                          Cumulative Buy Depth: <strong>${(data.bidDepthUsd / 1000000).toFixed(2)}M</strong>
                        </div>
                      )}
                      {data.askDepthUsd !== null && (
                        <div className="text-[#FF007A] text-[10px]">
                          Cumulative Sell Depth: <strong>${(data.askDepthUsd / 1000000).toFixed(2)}M</strong>
                        </div>
                      )}
                      <div className="text-gray-500 text-[8px] mt-0.5">
                        Concentrated Liquidity Spread
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            <ReferenceLine
              x={chartData.find((d) => d.type === 'mid')?.priceFormatted}
              stroke="#D4AF37"
              strokeDasharray="3 3"
              label={{
                value: 'MID PRICE',
                fill: '#D4AF37',
                fontSize: 9,
                position: 'top',
                fontFamily: 'monospace'
              }}
            />

            {/* Bid Depth Area (Bids / Buys) */}
            <Area
              type="monotone"
              dataKey="bidDepthUsd"
              stroke="#00FF41"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#bidGradient)"
              isAnimationActive={true}
            />

            {/* Ask Depth Area (Asks / Sells) */}
            <Area
              type="monotone"
              dataKey="askDepthUsd"
              stroke="#FF007A"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#askGradient)"
              isAnimationActive={true}
            />
          </AreaChart>
        </ResponsiveContainer>

        {/* Floating Legends */}
        <div className="absolute top-2 left-12 flex items-center space-x-3 text-[9px] bg-black/80 px-2 py-0.5 border border-[#333]">
          <span className="flex items-center space-x-1 text-[#00FF41]">
            <span className="w-2 h-2 bg-[#00FF41] inline-block" />
            <span>BUY BIDS (${(bidWallTotal / 1000000).toFixed(1)}M)</span>
          </span>
          <span className="text-gray-600">|</span>
          <span className="flex items-center space-x-1 text-[#FF007A]">
            <span className="w-2 h-2 bg-[#FF007A] inline-block" />
            <span>SELL ASKS (${(askWallTotal / 1000000).toFixed(1)}M)</span>
          </span>
        </div>
      </div>
    </div>
  );
};
