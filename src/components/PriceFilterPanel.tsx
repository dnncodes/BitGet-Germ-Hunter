import React, { useState } from 'react';
import {
  PriceFilterSettings,
  loadPriceFilter,
  savePriceFilter,
  PRICE_FILTER_BOUNDS,
} from '../engine/priceFilter';

/** Browser-backed store. Wrapped so the panel never throws when storage is unavailable. */
const browserStore = {
  getItem: (k: string): string | null => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k: string, v: string): void => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* storage unavailable: the save fails visibly via the status line */
    }
  },
};

export const PriceFilterPanel: React.FC = () => {
  const [saved, setSaved] = useState<PriceFilterSettings>(() => loadPriceFilter(browserStore));
  const [draftEnabled, setDraftEnabled] = useState(saved.enabled);
  const [draftMax, setDraftMax] = useState(String(saved.maxPriceUsd));
  const [status, setStatus] = useState<string | null>(null);

  const onSave = () => {
    const parsed = Number(draftMax);
    const result = savePriceFilter(browserStore, { enabled: draftEnabled, maxPriceUsd: parsed });
    if (result.ok === false) {
      setStatus(`Not saved: ${result.reason}`);
      return;
    }
    setSaved(result.value);
    setStatus('Saved. Applies to the next scan.');
  };

  const dirty = draftEnabled !== saved.enabled || Number(draftMax) !== saved.maxPriceUsd;

  return (
    <section className="bg-[#13171D] border border-[#2A303C] p-4 space-y-3" aria-label="Unit price filter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-slate-200">Unit price filter</h2>
          <p className="text-[11px] text-slate-500">
            Off by default. A price is not a value signal; use this only as a screen you choose.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={draftEnabled}
            onChange={(e) => setDraftEnabled(e.target.checked)}
            className="accent-[#D4AF37]"
          />
          Enable filter
        </label>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <label className="text-xs text-slate-400" htmlFor="price-filter-max">
          Maximum unit price (USD)
        </label>
        <input
          id="price-filter-max"
          type="number"
          inputMode="decimal"
          min={PRICE_FILTER_BOUNDS.min}
          max={PRICE_FILTER_BOUNDS.max}
          step="any"
          value={draftMax}
          disabled={!draftEnabled}
          onChange={(e) => setDraftMax(e.target.value)}
          className="w-40 bg-[#0B0E11] border border-[#2A303C] px-2 py-1 text-xs text-slate-100 font-mono tabular-nums disabled:opacity-40"
        />
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty}
          className="px-3 py-1.5 bg-[#D4AF37] hover:bg-[#c5a02f] disabled:opacity-40 text-black font-semibold text-xs cursor-pointer"
        >
          Save filter
        </button>
        <span className="text-[11px] text-slate-500 font-mono">
          Current: {saved.enabled ? `on, max $${saved.maxPriceUsd}` : 'off'}
        </span>
      </div>

      {status && (
        <p role="status" className="text-[11px] text-slate-400">
          {status}
        </p>
      )}
    </section>
  );
};
