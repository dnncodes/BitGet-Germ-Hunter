import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { GoldenGerm } from '../types';
import { AlertTriangle } from 'lucide-react';

interface PressureHeatmapD3Props {
  gem: GoldenGerm;
}

interface HourlyCandleBucket {
  index: number;
  label: string;
  returnPct: number;
  closePrice: number;
}

export const PressureHeatmapD3: React.FC<PressureHeatmapD3Props> = ({ gem }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<HourlyCandleBucket | null>(null);
  const [buckets, setBuckets] = useState<HourlyCandleBucket[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [feedSource, setFeedSource] = useState<string>('Unverified');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(
          `/api/token-sparkline?address=${encodeURIComponent(gem.contract_address)}&chain=${encodeURIComponent(
            gem.chain
          )}&ticker=${encodeURIComponent(gem.ticker)}`
        );
        const json = await res.json().catch(() => ({}));
        const prices: number[] = Array.isArray(json.prices)
          ? json.prices
          : Array.isArray(json.data?.prices)
          ? json.data.prices
          : [];
        if (active && prices.length >= 2) {
          const slice = prices.slice(-25);
          const derived: HourlyCandleBucket[] = [];
          for (let i = 1; i < slice.length; i++) {
            const prev = slice[i - 1];
            const curr = slice[i];
            const returnPct = prev > 0 ? ((curr - prev) / prev) * 100 : 0;
            derived.push({
              index: i - 1,
              label: `Bar ${i}/${slice.length - 1}`,
              returnPct,
              closePrice: curr,
            });
          }
          setBuckets(derived);
          setFeedSource(json.source || 'Live OHLCV Waterfall');
        } else if (active) {
          setBuckets([]);
          setFeedSource('No live hourly OHLCV candles');
        }
      } catch {
        if (active) {
          setBuckets([]);
          setFeedSource('Unavailable');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [gem.contract_address, gem.chain, gem.ticker]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || buckets.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const containerWidth = containerRef.current.clientWidth || 500;
    const height = 96;
    const margin = { top: 18, right: 12, bottom: 22, left: 12 };
    const width = containerWidth - margin.left - margin.right;

    svg.attr('width', containerWidth).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const cols = buckets.length;
    const cellGap = 3;
    const cellWidth = Math.max(10, (width - (cols - 1) * cellGap) / cols);
    const cellHeight = 36;

    const getColor = (ret: number) => {
      if (ret > 3) return '#00FF41';
      if (ret > 1) return '#10B981';
      if (ret > 0.1) return '#059669';
      if (ret >= -0.1) return '#262626';
      if (ret > -1) return '#B91C1C';
      if (ret > -3) return '#DC2626';
      return '#EF4444';
    };

    const cells = g
      .selectAll<SVGGElement, HourlyCandleBucket>('.heat-cell')
      .data(buckets)
      .enter()
      .append('g')
      .attr('class', 'heat-cell')
      .attr('transform', (_, i) => `translate(${i * (cellWidth + cellGap)}, 0)`)
      .style('cursor', 'pointer');

    cells
      .append('rect')
      .attr('width', cellWidth)
      .attr('height', cellHeight)
      .attr('fill', (d: HourlyCandleBucket) => getColor(d.returnPct))
      .attr('stroke', '#333333')
      .attr('stroke-width', 1)
      .on('mouseenter', function (_event, d: HourlyCandleBucket) {
        d3.select(this).attr('stroke', '#D4AF37').attr('stroke-width', 2);
        setHovered(d);
      })
      .on('mouseleave', function () {
        d3.select(this).attr('stroke', '#333333').attr('stroke-width', 1);
        setHovered(null);
      });
  }, [buckets]);

  const positiveCount = buckets.filter((b) => b.returnPct > 0).length;
  const positivePct = buckets.length > 0 ? ((positiveCount / buckets.length) * 100).toFixed(1) : '0.0';

  return (
    <div className="bg-black p-3 border border-[#333] space-y-2.5 font-mono">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-2">
        <span className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-wider">
          LIVE HOURLY RETURN POLARITY HEATMAP ({feedSource})
        </span>
        <span className="text-[10px] text-gray-400">
          {buckets.length > 0 ? `Green Bars: ${positivePct}% (${positiveCount}/${buckets.length})` : 'Awaiting OHLCV'}
        </span>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-[11px] text-gray-500">Fetching verified hourly candles...</div>
      ) : buckets.length === 0 ? (
        <div className="py-5 text-center text-[11px] text-gray-400 space-y-1">
          <AlertTriangle className="w-4 h-4 text-amber-400 mx-auto" />
          <p>Live hourly OHLCV candles are currently unavailable for ${gem.ticker}.</p>
          <p className="text-[10px] text-gray-500">Synthetic sine-wave volume heatmaps have been removed.</p>
        </div>
      ) : (
        <>
          <div ref={containerRef} className="w-full overflow-x-auto">
            <svg ref={svgRef} className="w-full" />
          </div>
          <div className="p-2 bg-[#121212] border border-[#222] text-[10px] text-gray-400 flex items-center justify-between">
            {hovered ? (
              <>
                <span className="text-[#D4AF37] font-bold">{hovered.label}</span>
                <span>
                  Close: <strong className="text-white">${hovered.closePrice.toFixed(6)}</strong> | Return:{' '}
                  <strong className={hovered.returnPct >= 0 ? 'text-[#00FF41]' : 'text-red-400'}>
                    {hovered.returnPct >= 0 ? '+' : ''}
                    {hovered.returnPct.toFixed(2)}%
                  </strong>
                </span>
              </>
            ) : (
              <span>Hover any live candle bucket to inspect verified hourly close &amp; return %.</span>
            )}
          </div>
        </>
      )}
    </div>
  );
};
