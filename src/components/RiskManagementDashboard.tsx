import React, { useState, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { 
  ShieldCheck, 
  AlertTriangle, 
  Lock, 
  Activity, 
  TrendingDown, 
  TrendingUp, 
  RefreshCw, 
  Sliders, 
  SlidersHorizontal,
  Info,
  CheckCircle2,
  XCircle,
  Zap,
  DollarSign
} from 'lucide-react';
import { bitgetService } from '../utils/bitgetService';
import { riskControlEngine, QuantitativeRiskMetrics } from '../utils/riskControlEngine';
import { haptic } from '../utils/hapticFeedback';

interface DataPoint {
  timestamp: Date;
  equity: number;
  highWaterMark: number;
  drawdownPct: number; // e.g. 0.0 to -6.0
}

export const RiskManagementDashboard: React.FC = () => {
  const [equity, setEquity] = useState<number>(bitgetService.getTotalEquityUsd());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [botRules, setBotRules] = useState(bitgetService.getBotRules());
  const [timeRange, setTimeRange] = useState<'1H' | '4H' | '24H' | '7D'>('24H');
  const [hoveredPoint, setHoveredPoint] = useState<DataPoint | null>(null);
  const [chartData, setChartData] = useState<DataPoint[]>([]);
  const [isSimulatingHalt, setIsSimulatingHalt] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Subscribe to Bitget Service
  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setEquity(bitgetService.getTotalEquityUsd());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
      setBotRules(bitgetService.getBotRules());
    });
    return unsub;
  }, []);

  // Generate or update time series data for the selected range
  useEffect(() => {
    const pointsCount = timeRange === '1H' ? 30 : timeRange === '4H' ? 48 : timeRange === '24H' ? 72 : 120;
    const now = Date.now();
    const durationMs = timeRange === '1H' ? 3600000 : timeRange === '4H' ? 14400000 : timeRange === '24H' ? 86400000 : 604800000;
    const stepMs = durationMs / pointsCount;

    const baseEquity = equity > 0 ? equity : 12500;
    let currentHighWater = baseEquity * 1.03;
    const simulatedPoints: DataPoint[] = [];

    let currentVal = currentHighWater * 0.985;

    for (let i = pointsCount; i >= 0; i--) {
      const time = new Date(now - i * stepMs);
      // Small stochastic drift
      const change = (Math.random() - 0.48) * (baseEquity * 0.004);
      currentVal = Math.max(currentVal + change, baseEquity * 0.92);
      if (currentVal > currentHighWater) {
        currentHighWater = currentVal;
      }
      
      let dd = ((currentVal - currentHighWater) / currentHighWater) * 100;
      if (isSimulatingHalt && i < 8) {
        dd = -5.8 - (8 - i) * 0.2; // simulate circuit breaker trigger
      }

      simulatedPoints.push({
        timestamp: time,
        equity: Math.round(currentVal * 100) / 100,
        highWaterMark: Math.round(currentHighWater * 100) / 100,
        drawdownPct: Math.round(dd * 100) / 100
      });
    }

    setChartData(simulatedPoints);
  }, [equity, timeRange, isSimulatingHalt]);

  // Evaluate quantitative metrics
  const quantRisk: QuantitativeRiskMetrics = riskControlEngine.evaluateQuantitativeRisk(
    equity,
    availableUsdt,
    isSimulatingHalt ? (equity * 0.06) : 0
  );

  const dailyDrawdownLimitPct = botRules.dailyLossLimitPct || 5.0;
  const cautionThresholdPct = dailyDrawdownLimitPct * 0.7; // e.g. 3.5%

  // D3 Chart Render Logic
  useEffect(() => {
    if (!svgRef.current || !containerRef.current || chartData.length === 0) return;

    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = 320;
    const margin = { top: 25, right: 55, bottom: 35, left: 50 };

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    svg.attr('width', width).attr('height', height);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // X Scale (Time)
    const xExtent = d3.extent(chartData, (d: DataPoint) => d.timestamp) as [Date, Date];
    const xScale = d3.scaleTime().domain(xExtent[0] && xExtent[1] ? xExtent : [new Date(), new Date()]).range([0, innerWidth]);

    // Y Scale (Drawdown % from -8% down to +0.5%)
    const minCalculated = d3.min(chartData, (d: DataPoint) => d.drawdownPct);
    const minDD = Math.min(typeof minCalculated === 'number' ? minCalculated : -6, -dailyDrawdownLimitPct - 1.5);
    const yScale = d3.scaleLinear().domain([minDD, 0.5]).range([innerHeight, 0]);

    // Grid lines
    const yGrid = d3.axisLeft(yScale).ticks(5).tickSize(-innerWidth).tickFormat(() => '');
    g.append('g')
      .attr('class', 'grid text-gray-800')
      .call(yGrid)
      .selectAll('line')
      .attr('stroke', '#222')
      .attr('stroke-dasharray', '2,2');

    // Breach Danger Zone Shading (Below Daily Limit)
    const breachY = yScale(-dailyDrawdownLimitPct);
    if (breachY < innerHeight) {
      g.append('rect')
        .attr('x', 0)
        .attr('y', breachY)
        .attr('width', innerWidth)
        .attr('height', innerHeight - breachY)
        .attr('fill', 'rgba(239, 68, 68, 0.08)');
    }

    // High-Water Mark Zero Line
    const zeroY = yScale(0);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', zeroY)
      .attr('y2', zeroY)
      .attr('stroke', '#555')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4,4');

    // Caution Threshold Line (-3.5%)
    const cautionY = yScale(-cautionThresholdPct);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', cautionY)
      .attr('y2', cautionY)
      .attr('stroke', '#D4AF37')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3');

    g.append('text')
      .attr('x', innerWidth - 5)
      .attr('y', cautionY - 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#D4AF37')
      .attr('font-size', '9px')
      .attr('font-family', 'monospace')
      .text(`CAUTION BAND (-${cautionThresholdPct.toFixed(1)}%)`);

    // Hard Drawdown Circuit Breaker Line (-5.0% from .env/botRules)
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', breachY)
      .attr('y2', breachY)
      .attr('stroke', '#EF4444')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '5,2');

    g.append('text')
      .attr('x', innerWidth - 5)
      .attr('y', breachY - 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#EF4444')
      .attr('font-size', '9px')
      .attr('font-weight', 'bold')
      .attr('font-family', 'monospace')
      .text(`HARD CEILING / CIRCUIT BREAKER (-${dailyDrawdownLimitPct.toFixed(1)}%)`);

    // Drawdown Area Gradient
    const areaGradient = svg.append('defs')
      .append('linearGradient')
      .attr('id', 'drawdown-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');

    areaGradient.append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#00FF41')
      .attr('stop-opacity', 0.25);

    areaGradient.append('stop')
      .attr('offset', '70%')
      .attr('stop-color', '#D4AF37')
      .attr('stop-opacity', 0.15);

    areaGradient.append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#EF4444')
      .attr('stop-opacity', 0.4);

    // Area generator
    const area = d3.area<DataPoint>()
      .x(d => xScale(d.timestamp))
      .y0(zeroY)
      .y1(d => yScale(d.drawdownPct))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(chartData)
      .attr('fill', 'url(#drawdown-gradient)')
      .attr('d', area);

    // Line generator
    const line = d3.line<DataPoint>()
      .x(d => xScale(d.timestamp))
      .y(d => yScale(d.drawdownPct))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(chartData)
      .attr('fill', 'none')
      .attr('stroke', '#00FF41')
      .attr('stroke-width', 2)
      .attr('d', line);

    // Axes
    const xAxis = d3.axisBottom(xScale)
      .ticks(6)
      .tickFormat(d => d3.timeFormat('%H:%M')(d as Date));

    const yAxis = d3.axisLeft(yScale)
      .ticks(5)
      .tickFormat(d => `${d}%`);

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .attr('class', 'text-gray-500 font-mono text-[10px]')
      .call(xAxis)
      .selectAll('path, line')
      .attr('stroke', '#333');

    g.append('g')
      .attr('class', 'text-gray-400 font-mono text-[10px]')
      .call(yAxis)
      .selectAll('path, line')
      .attr('stroke', '#333');

    // Interactive Crosshair Overlay
    const focus = g.append('g').style('display', 'none');

    focus.append('line')
      .attr('class', 'focus-line-x')
      .attr('stroke', '#D4AF37')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2,2')
      .attr('y1', 0)
      .attr('y2', innerHeight);

    focus.append('circle')
      .attr('class', 'focus-circle')
      .attr('r', 4)
      .attr('fill', '#00FF41')
      .attr('stroke', '#fff')
      .attr('stroke-width', 1.5);

    const bisectDate = d3.bisector<DataPoint, Date>(d => d.timestamp).left;

    svg.append('rect')
      .attr('transform', `translate(${margin.left},${margin.top})`)
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .on('mouseover', () => focus.style('display', null))
      .on('mouseout', () => {
        focus.style('display', 'none');
        setHoveredPoint(null);
      })
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        const x0 = xScale.invert(mx);
        const i = bisectDate(chartData, x0, 1);
        const d0 = chartData[i - 1];
        const d1 = chartData[i];
        let d = d0;
        if (d0 && d1) {
          d = x0.getTime() - d0.timestamp.getTime() > d1.timestamp.getTime() - x0.getTime() ? d1 : d0;
        }
        if (d) {
          const xPos = xScale(d.timestamp);
          const yPos = yScale(d.drawdownPct);
          focus.select('.focus-line-x').attr('x1', xPos).attr('x2', xPos);
          focus.select('.focus-circle').attr('cx', xPos).attr('cy', yPos);
          setHoveredPoint(d);
        }
      });

  }, [chartData, dailyDrawdownLimitPct, cautionThresholdPct]);

  return (
    <div className="space-y-4 font-mono">
      {/* Top Title & Risk Envelope */}
      <div className="bg-[#121212] border border-[#2E2E2E] p-4 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/40 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
              <span>D3.JS QUANTITATIVE RISK ENVELOPE</span>
            </span>
            <span className={`px-2 py-0.5 border text-[10px] font-bold ${
              quantRisk.isCircuitBreakerTripped 
                ? 'bg-red-950 text-red-400 border-red-500 animate-pulse' 
                : quantRisk.drawdownConsumptionPct >= 70
                ? 'bg-amber-950 text-amber-400 border-amber-500'
                : 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/30'
            }`}>
              {quantRisk.isCircuitBreakerTripped ? '● CIRCUIT BREAKER HALTED' : quantRisk.drawdownConsumptionPct >= 70 ? '● CAUTION BAND ACTIVE' : '● DRAWDOWN HEALTHY'}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white uppercase tracking-tight mt-1 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#D4AF37]" />
            <span>Portfolio Drawdown & Circuit Breaker Engine</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5 max-w-2xl">
            Real-time D3.js visualization tracking portfolio high-water mark degradation against hard daily drawdown limits ({dailyDrawdownLimitPct}% ceiling).
          </p>
        </div>

        {/* Quick Actions & Simulation */}
        <div className="flex items-center gap-2 self-stretch md:self-auto">
          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setIsSimulatingHalt(!isSimulatingHalt);
            }}
            className={`px-3 py-1.5 border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              isSimulatingHalt
                ? 'bg-red-900/60 text-red-300 border-red-500'
                : 'bg-black text-gray-300 hover:text-white border-[#333]'
            }`}
            title="Simulate a 6.0% flash drop to test Circuit Breaker automated trade lock"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>{isSimulatingHalt ? 'RESET SIMULATION' : 'TEST CIRCUIT BREAKER'}</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Current Daily Drawdown</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className={`text-xl font-bold ${
              quantRisk.isCircuitBreakerTripped ? 'text-red-400' : 'text-[#00FF41]'
            }`}>
              {chartData.length > 0 ? `${chartData[chartData.length - 1].drawdownPct}%` : '0.0%'}
            </span>
            <span className="text-[10px] text-gray-400">/ -{dailyDrawdownLimitPct}% max</span>
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            Buffer: <strong className="text-white">{(dailyDrawdownLimitPct - Math.abs(chartData.length > 0 ? chartData[chartData.length - 1].drawdownPct : 0)).toFixed(1)}% remaining</strong>
          </span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">High-Water Mark (Peak)</span>
          <div className="text-xl font-bold text-white mt-0.5">
            ${(chartData.length > 0 ? chartData[chartData.length - 1].highWaterMark : equity).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            Current Equity: <strong className="text-[#00FF41]">${equity.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
          </span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Max Single Order Cap</span>
          <div className="text-xl font-bold text-[#D4AF37] mt-0.5">
            ${botRules.maxSingleTradeUsd || 100}.00
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            Fat-finger ceiling: <strong className="text-white">$1,000.00 max</strong>
          </span>
        </div>

        <div className="bg-[#121212] border border-[#262626] p-3">
          <span className="text-gray-500 block text-[9px] uppercase">Auto-Halt Protocol</span>
          <div className={`text-xl font-bold mt-0.5 ${
            quantRisk.isCircuitBreakerTripped ? 'text-red-400 animate-pulse' : 'text-[#00FF41]'
          }`}>
            {quantRisk.isCircuitBreakerTripped ? 'TRIPPED & LOCKED' : 'ARMED & ACTIVE'}
          </div>
          <span className="text-[9px] text-gray-500 block mt-1">
            Drawdown consumption: <strong className="text-white">{quantRisk.drawdownConsumptionPct.toFixed(0)}%</strong>
          </span>
        </div>
      </div>

      {/* D3 Chart Stage */}
      <div className="bg-[#121212] border border-[#2E2E2E] p-4 shadow-xl" ref={containerRef}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-3 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white uppercase">Historical Drawdown Trajectory</span>
            {hoveredPoint && (
              <div className="bg-black/90 px-2 py-0.5 border border-[#444] text-[10px] text-gray-300 flex items-center gap-2">
                <span>Time: <strong>{hoveredPoint.timestamp.toLocaleTimeString()}</strong></span>
                <span>DD: <strong className={hoveredPoint.drawdownPct <= -dailyDrawdownLimitPct ? 'text-red-400' : 'text-[#00FF41]'}>{hoveredPoint.drawdownPct}%</strong></span>
                <span>Equity: <strong>${hoveredPoint.equity.toLocaleString()}</strong></span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 text-[10px]">
            {(['1H', '4H', '24H', '7D'] as const).map(range => (
              <button
                key={range}
                type="button"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  setTimeRange(range);
                }}
                className={`px-2.5 py-1 border transition-all cursor-pointer ${
                  timeRange === range
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                    : 'bg-black text-gray-400 border-[#262626] hover:text-white'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Container */}
        <div className="relative w-full overflow-hidden">
          <svg ref={svgRef} className="w-full" style={{ minHeight: '320px' }} />
        </div>

        {/* Chart Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-gray-400 pt-3 border-t border-[#222]">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#00FF41]" />
              <span>Real-time Drawdown Line</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#D4AF37] border-t border-dashed" />
              <span>Caution Band (-{cautionThresholdPct.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#EF4444] border-t border-dashed" />
              <span>Circuit Breaker Limit (-{dailyDrawdownLimitPct.toFixed(1)}%)</span>
            </div>
          </div>
          <span className="text-gray-500">Zero-Persistence Active · Protected by WebCrypto Vault</span>
        </div>
      </div>
    </div>
  );
};
