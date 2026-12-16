// src/hooks/usePriceFeedWithTrailingStop.ts
import { useEffect, useState } from 'react';
import { useTrailingStop } from '../utils/simulation';

/**
 * Live price feed + trailing stop logic.
 * - Polls Bitget for current price every N seconds.
 * - Triggers exit when drawdown >= trailingPct.
 */
export function usePriceFeedWithTrailingStop(
  symbol: string,
  entryPrice: number,
  trailingPct: number,
  pollIntervalMs = 5000
) {
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const { shouldExit, peakPrice, drawdownPct } = useTrailingStop(
    entryPrice,
    trailingPct,
    currentPrice ?? entryPrice
  );

  useEffect(() => {
    // Price is read from the server's public ticker route. The browser never
    // holds or uses the Bitget API secret (audit H-1).
    // Clear any previous symbol's price so a new position never reads a stale quote.
    setCurrentPrice(null);
    if (!symbol) return;

    let cancelled = false;

    const fetchPrice = async () => {
      try {
        const res = await fetch(`/api/bitget/ticker?symbol=${encodeURIComponent(symbol)}`);
        if (!res.ok) throw new Error(`ticker HTTP ${res.status}`);
        const body = await res.json();
        const price = Number(body?.ticker?.lastPr);
        if (!cancelled && !isNaN(price)) {
          setCurrentPrice(price);
        }
      } catch (err) {
        console.error('Price feed error:', err);
      }
    };

    fetchPrice();
    const id = setInterval(fetchPrice, pollIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [symbol, pollIntervalMs]);

  return { currentPrice, shouldExit, peakPrice, drawdownPct };
}
