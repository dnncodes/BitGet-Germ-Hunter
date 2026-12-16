import React, { useMemo } from 'react';
import { auditSignals, Candle, SignalRecord, GroupStats } from '../audit/signalLedger';

interface Props {
  signals: SignalRecord[];
  /** Candles keyed by signal id. Signals without an entry report NO DATA. */
  candlesBySignalId: Record<string, Candle[]>;
}

const pct = (v: number | null) => (v === null ? 'N/A' : `${(v * 100).toFixed(1)}%`);

const Stat: React.FC<{ label: string; stats: GroupStats }> = ({ label, stats }) => (
  <div className="bg-[#0B0E11] border border-[#2A303C] p-3 space-y-1">
    <div className="text-[11px] text-slate-500">{label}</div>
    <div className="text-sm font-mono tabular-nums text-slate-100">{pct(stats.avgPnlPct)} avg</div>
    <div className="text-[11px] font-mono tabular-nums text-slate-400">
      n={stats.count} · hit {pct(stats.hitRate)} · stop {pct(stats.stopRate)} · sum {pct(stats.sumPnlPct)}
    </div>
  </div>
);

export const SignalHistoryPanel: React.FC<Props> = ({ signals, candlesBySignalId }) => {
  const { outcomes, summary } = useMemo(
    () => auditSignals(signals, candlesBySignalId),
    [signals, candlesBySignalId],
  );

  return (
    <section className="bg-[#13171D] border border-[#2A303C] p-4 space-y-3" aria-label="Signal history">
      <div>
        <h2 className="text-xs font-semibold text-slate-200">Signal history and counterfactual PnL</h2>
        <p className="text-[11px] text-slate-500">
          Every signal is replayed on candles after it was generated. Missed PnL assumes the trade was taken at the
          recorded entry price with no slippage or fees. Signals without candle data are excluded.
        </p>
      </div>

      {signals.length === 0 ? (
        <p className="text-xs text-slate-400">
          No signals recorded yet. History appears here once scans generate signals.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <Stat label="All signals" stats={summary.all} />
            <Stat label="Taken" stats={summary.taken} />
            <Stat label="Missed (not taken)" stats={summary.missed} />
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            total {summary.totalSignals} · scored {summary.withData} · no data {summary.noData}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono tabular-nums">
              <thead className="text-slate-500 text-left">
                <tr>
                  <th className="py-1 pr-3">Symbol</th>
                  <th className="py-1 pr-3">Generated</th>
                  <th className="py-1 pr-3">Decision</th>
                  <th className="py-1 pr-3">Exit</th>
                  <th className="py-1 pr-3 text-right">PnL</th>
                </tr>
              </thead>
              <tbody className="text-slate-300">
                {signals.map((s) => {
                  const o = outcomes.find((x) => x.signalId === s.id);
                  return (
                    <tr key={s.id} className="border-t border-[#2A303C]">
                      <td className="py-1 pr-3">{s.symbol}</td>
                      <td className="py-1 pr-3">{s.generatedAt}</td>
                      <td className="py-1 pr-3">{s.decision}</td>
                      <td className="py-1 pr-3">{o?.exitReason ?? 'N/A'}</td>
                      <td className="py-1 pr-3 text-right">{pct(o?.pnlPct ?? null)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
