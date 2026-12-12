import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, TrendingUp, DollarSign, AlertTriangle, ShieldCheck } from 'lucide-react';
import { DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig } from '../engine/scanTypes';
import { computePositionSizingAndKelly } from '../engine/quantEngine';

interface PortfolioCalculatorProps {
  snapshots?: GermSnapshot[];
  scanConfig?: ScanConfig;
}

function fmtPrice(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '$0.00';
  if (p < 0.0001) return `$${p.toFixed(7)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toFixed(2)}`;
}

export const PortfolioCalculator: React.FC<PortfolioCalculatorProps> = ({
  snapshots = [],
  scanConfig = DEFAULT_SCAN_CONFIG,
}) => {
  const [portfolioSize, setPortfolioSize] = useState<number>(10000);
  const [riskPerTradePct, setRiskPerTradePct] = useState<number>(1.5);
  const [stopLossPct, setStopLossPct] = useState<number>(
    Math.round((scanConfig.stopLossPct && scanConfig.stopLossPct <= 1 ? scanConfig.stopLossPct * 100 : scanConfig.stopLossPct || 15))
  );

  const orderedSnapshots = useMemo(() => {
    return [...snapshots].sort((a, b) => {
      const rankWeight = (s: GermSnapshot) =>
        s.status === 'QUALIFIED' ? 0 : s.status === 'WATCH' ? 1 : 2;
      const diff = rankWeight(a) - rankWeight(b);
      if (diff !== 0) return diff;
      return b.compositeScore - a.compositeScore;
    });
  }, [snapshots]);

  const [selectedTokenId, setSelectedTokenId] = useState<string>(orderedSnapshots[0]?.id || '');

  useEffect(() => {
    if (orderedSnapshots.length === 0) {
      setSelectedTokenId('');
      return;
    }
    if (!orderedSnapshots.some((s) => s.id === selectedTokenId)) {
      setSelectedTokenId(orderedSnapshots[0].id);
    }
  }, [orderedSnapshots, selectedTokenId]);

  const selectedSnap =
    orderedSnapshots.find((s) => s.id === selectedTokenId) || orderedSnapshots[0] || null;

  const sizing = useMemo(() => {
    if (!selectedSnap || selectedSnap.priceUsd <= 0) return null;
    const entry = selectedSnap.priceUsd;
    const stopPrice = entry * (1 - stopLossPct / 100);
    const targets = selectedSnap.tradePlan?.targetPrices || [];
    const tp1 = targets[0]?.priceUsd || entry * 1.25;
    const tp2 = targets[1]?.priceUsd || entry * 1.5;
    const tp3 = targets[2]?.priceUsd || entry * 2.0;
    const winProb = Math.min(0.75, Math.max(0.35, selectedSnap.compositeScore / 130));
    const liquidityCapUsd = selectedSnap.liquidityUsd > 0 ? selectedSnap.liquidityUsd * 0.005 : portfolioSize * 0.05;
    const maxPositionUsd = Math.min(portfolioSize * 0.05, liquidityCapUsd);

    const kellyResult = computePositionSizingAndKelly({
      equityUsd: portfolioSize,
      availableUsdtUsd: portfolioSize,
      maxRiskPct: riskPerTradePct,
      entryPrice: entry,
      stopLossPrice: stopPrice,
      takeProfit1Price: tp2,
      winProbability: winProb,
      kellyFractionMultiplier: 0.25,
      useKellyCap: true,
      maxPositionUsd,
      maxConcurrentExposureUsd: portfolioSize * 0.25,
      currentOpenExposureUsd: 0,
      dailyRealizedPnlUsd: 0,
      dailyUnrealizedPnlUsd: 0,
      maxDailyDrawdownPct: 5,
      feeAndSlippagePct: 0.35,
    });

    const maxLossUsd = kellyResult.finalPositionUsd * (stopLossPct / 100);
    const expectedValueR = winProb * kellyResult.payoffRatioB - (1 - winProb);
    return {
      ...kellyResult,
      liquidityCapUsd,
      expectedValueR,
      stopPrice,
      tp1,
      tp2,
      tp3,
      maxLossUsd,
    };
  }, [selectedSnap, portfolioSize, riskPerTradePct, stopLossPct]);

  return (
    <div className="space-y-4">
      <div className="bg-[#121212] border border-[#333] p-5 shadow-xl">
        <div className="flex items-center space-x-2 text-[#D4AF37] font-mono text-[10px] uppercase font-bold mb-1.5">
          <Calculator className="w-3.5 h-3.5" />
          <span>DETERMINISTIC QUARTER-KELLY &amp; LIQUIDITY-CAPPED SIZING MODEL</span>
        </div>
        <h2 className="text-lg font-bold text-white font-sans tracking-tight">
          Live Risk-Adjusted Position Sizing Calculator
        </h2>
        <p className="text-xs text-gray-400 mt-1 font-mono">
          Bound strictly to verified live scan snapshots. Enforces net-of-fee Quarter-Kelly sizing, 5% equity ceiling, and 0.5% DEX liquidity impact cap.
        </p>

        {!selectedSnap || !sizing ? (
          <div className="mt-4 p-8 bg-black border border-[#222] text-center font-mono text-xs text-gray-400 space-y-2">
            <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto" />
            <p className="text-gray-200 font-semibold">No live scan snapshots available for sizing.</p>
            <p className="text-[11px] text-gray-500">
              Run a fresh live scan on the Radar tab to load real-time token prices and liquidity depths.
            </p>
          </div>
        ) : (
          <>
            {/* Inputs */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
                  Portfolio Equity ($)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min={100}
                    value={portfolioSize}
                    onChange={(e) => setPortfolioSize(Math.max(100, Number(e.target.value) || 100))}
                    className="w-full pl-8 pr-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
                  Risk Per Trade (%)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  max={5}
                  value={riskPerTradePct}
                  onChange={(e) => setRiskPerTradePct(Math.min(5, Math.max(0.25, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
                  Stop-Loss Distance (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min={2}
                  max={35}
                  value={stopLossPct}
                  onChange={(e) => setStopLossPct(Math.min(35, Math.max(2, Number(e.target.value) || 10)))}
                  className="w-full px-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono text-gray-400 mb-1 uppercase font-semibold">
                  Live Scanned Token
                </label>
                <select
                  value={selectedSnap.id}
                  onChange={(e) => setSelectedTokenId(e.target.value)}
                  className="w-full px-3 py-1.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                >
                  {orderedSnapshots.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      ${snap.symbol} ({snap.chain}) · {fmtPrice(snap.priceUsd)} [{snap.status}]
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedSnap.status !== 'QUALIFIED' && (
              <div className="mt-3 p-2.5 bg-amber-950/30 border border-amber-500/40 text-amber-300 font-mono text-[11px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Advisory: ${selectedSnap.symbol} is currently marked <strong>{selectedSnap.status}</strong> ({selectedSnap.disqualificationReasons[0] || 'did not pass all hard gates'}). Automated execution remains blocked.
                </span>
              </div>
            )}

            {/* Calculation Cards */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
              <div className="bg-black p-3 border border-[#222]">
                <div className="text-gray-500 uppercase text-[9px]">
                  CAPPED POSITION NOTIONAL (BINDING: {sizing.cappedBy})
                </div>
                <div className="text-[#D4AF37] font-bold text-lg mt-0.5">
                  ${sizing.finalPositionUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                </div>
                <div className="text-gray-400 text-[10px] mt-0.5">
                  ≈ {sizing.recommendedQty.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${selectedSnap.symbol} @ {fmtPrice(selectedSnap.priceUsd)}
                </div>
              </div>

              <div className="bg-black p-3 border border-red-900/50">
                <div className="text-gray-500 uppercase text-[9px]">
                  MAX LOSS AT STOP (-{stopLossPct}%)
                </div>
                <div className="text-red-400 font-bold text-lg mt-0.5">
                  -${sizing.maxLossUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                </div>
                <div className="text-gray-400 text-[10px] mt-0.5">
                  Hard Stop: {fmtPrice(sizing.stopPrice)} · 0.25x Kelly: {(sizing.kellySafeFraction * 100).toFixed(2)}%
                </div>
              </div>

              <div className="bg-black p-3 border border-[#00FF41]/30">
                <div className="text-gray-500 uppercase text-[9px]">
                  EXPECTED VALUE (NET OF 35BPS FEES)
                </div>
                <div className={`font-bold text-lg mt-0.5 ${sizing.expectedValueR >= 0 ? 'text-[#00FF41]' : 'text-red-400'}`}>
                  {sizing.expectedValueR >= 0 ? '+' : ''}{sizing.expectedValueR.toFixed(2)}R
                </div>
                <div className="text-gray-400 text-[10px] mt-0.5">
                  R:R {sizing.payoffRatioB.toFixed(2)}x · Liq Cap: ${(sizing.liquidityCapUsd).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>

            {/* Live Trade Plan Ladder */}
            <div className="mt-4 p-3 bg-black border border-[#333]">
              <h4 className="text-[10px] font-mono uppercase font-bold text-[#D4AF37] mb-2 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#00FF41]" />
                <span>SNAPSHOT-BOUND PROFIT LADDER (${selectedSnap.symbol} · RUN {selectedSnap.runId})</span>
              </h4>

              <div className="space-y-1.5 text-xs font-mono tabular-nums">
                <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-gray-300 text-[11px]">
                    <strong className="text-[#00FF41]">TP1 (Trim 35%):</strong> De-risk initial entry &amp; move stop to breakeven.
                  </span>
                  <span className="text-[#00FF41] font-bold text-[11px]">
                    {fmtPrice(sizing.tp1)} (+{(((sizing.tp1 - selectedSnap.priceUsd) / selectedSnap.priceUsd) * 100).toFixed(1)}%)
                  </span>
                </div>

                <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-gray-300 text-[11px]">
                    <strong className="text-[#D4AF37]">TP2 (Trim 35%):</strong> Capture primary asymmetric impulse leg.
                  </span>
                  <span className="text-[#D4AF37] font-bold text-[11px]">
                    {fmtPrice(sizing.tp2)} (+{(((sizing.tp2 - selectedSnap.priceUsd) / selectedSnap.priceUsd) * 100).toFixed(1)}%)
                  </span>
                </div>

                <div className="p-2 bg-[#121212] border border-[#222] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-gray-300 text-[11px]">
                    <strong className="text-cyan-400">TP3 (Runner 30%):</strong> Trail remaining units under structural higher lows.
                  </span>
                  <span className="text-cyan-400 font-bold text-[11px]">
                    {fmtPrice(sizing.tp3)} (+{(((sizing.tp3 - selectedSnap.priceUsd) / selectedSnap.priceUsd) * 100).toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-[#222] flex items-center justify-between text-[10px] text-gray-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
                  Audit Status: {selectedSnap.securityAuditStatus || 'UNVERIFIED'}
                </span>
                <span>Snapshot fetched: {selectedSnap.fetchedAt.slice(0, 19).replace('T', ' ')} UTC</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
