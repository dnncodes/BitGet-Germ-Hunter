import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, AreaChart, Area, Tooltip, YAxis } from 'recharts';
import { TrendingUp, TrendingDown, Activity } from 'lucide-react';
import { TokenSparklineData } from '../types';

interface MiniSparklineProps {
  ticker: string;
  contractAddress: string;
  currentPrice: number;
  compact?: boolean;
}

export const MiniSparkline: React.FC<MiniSparklineProps> = ({
  ticker,
  contractAddress,
  currentPrice,
  compact = false
}) => {
  const [data, setData] = useState<TokenSparklineData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    const fetchSparkline = async () => {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/token-sparkline?ticker=${encodeURIComponent(ticker)}&address=${encodeURIComponent(
            contractAddress
          )}&price=${encodeURIComponent(currentPrice)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data && isMounted) {
            setData(json.data);
          }
        }
      } catch (err) {
        console.warn('Sparkline fetch error fallback:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchSparkline();

    return () => {
      isMounted = false;
    };
  }, [ticker, contractAddress, currentPrice]);

  // Fallback synthetic data if loading or offline
  const chartPoints = data?.points || [
    { hour: '24h ago', timeLabel: '00:00', price: currentPrice * 0.92, rawPrice: currentPrice * 0.92 },
    { hour: '18h ago', timeLabel: '06:00', price: currentPrice * 0.95, rawPrice: currentPrice * 0.95 },
    { hour: '12h ago', timeLabel: '12:00', price: currentPrice * 0.91, rawPrice: currentPrice * 0.91 },
    { hour: '6h ago', timeLabel: '18:00', price: currentPrice * 0.98, rawPrice: currentPrice * 0.98 },
    { hour: 'Now', timeLabel: 'Now', price: currentPrice, rawPrice: currentPrice }
  ];

  const isPositive = data ? data.isPositive : true;
  const strokeColor = isPositive ? '#00FF41' : '#FF3B30';
  const fillColor = isPositive ? 'rgba(0, 255, 65, 0.15)' : 'rgba(255, 59, 48, 0.15)';
  const changeVal = data ? data.priceChange24h : 8.4;

  const minP = data?.minPrice || Math.min(...chartPoints.map((p) => p.price));
  const maxP = data?.maxPrice || Math.max(...chartPoints.map((p) => p.price));

  const formatPriceStr = (val: number) => {
    if (val < 0.0001) return `$${val.toFixed(6)}`;
    if (val < 0.01) return `$${val.toFixed(5)}`;
    if (val < 1) return `$${val.toFixed(4)}`;
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div
      id={`sparkline-${ticker.toLowerCase()}`}
      className="bg-black/60 border border-[#222] p-2 flex flex-col justify-between select-none relative overflow-hidden group hover:border-[#333] transition-colors"
      style={{ minHeight: compact ? '70px' : '88px' }}
    >
      {/* Header Info */}
      <div className="flex items-center justify-between gap-1 mb-1 z-10">
        <div className="flex items-center space-x-1">
          <Activity className="w-2.5 h-2.5 text-gray-400" />
          <span className="text-[9px] font-mono text-gray-400 uppercase tracking-wider">
            24H TREND
          </span>
        </div>

        <div
          className={`flex items-center space-x-0.5 text-[10px] font-mono font-bold ${
            isPositive ? 'text-[#00FF41]' : 'text-[#FF3B30]'
          }`}
        >
          {isPositive ? (
            <TrendingUp className="w-2.5 h-2.5 shrink-0" />
          ) : (
            <TrendingDown className="w-2.5 h-2.5 shrink-0" />
          )}
          <span>{isPositive ? `+${changeVal.toFixed(1)}%` : `${changeVal.toFixed(1)}%`}</span>
        </div>
      </div>

      {/* Mini Chart Area */}
      <div className="w-full h-10 relative">
        {loading && !data && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-[9px] font-mono text-gray-500">
            LOADING...
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartPoints} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
            <defs>
              <linearGradient id={`sparkGrad-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.4} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <YAxis domain={['dataMin', 'dataMax']} hide />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const pt = payload[0].payload;
                  return (
                    <div className="bg-[#0A0A0A] border border-[#333] px-2 py-1 shadow-xl text-[10px] font-mono pointer-events-none z-50">
                      <div className="text-gray-400 text-[8px]">{pt.timeLabel || pt.hour}</div>
                      <div className={`font-bold ${isPositive ? 'text-[#00FF41]' : 'text-[#FF3B30]'}`}>
                        {formatPriceStr(pt.price)}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke={strokeColor}
              strokeWidth={1.5}
              fillOpacity={1}
              fill={`url(#sparkGrad-${ticker})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Range Footer */}
      {!compact && (
        <div className="flex items-center justify-between text-[8px] font-mono text-gray-500 mt-1 border-t border-[#1C1C1C] pt-0.5 z-10">
          <span>L: {formatPriceStr(minP)}</span>
          <span>H: {formatPriceStr(maxP)}</span>
        </div>
      )}
    </div>
  );
};
