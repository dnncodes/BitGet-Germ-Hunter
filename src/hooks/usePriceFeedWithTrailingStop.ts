// src/hooks/usePriceFeedWithTrailingStop.ts
import { useEffect, useState } from 'react';
import { useTrailingStop } from '../utils/simulation';
import { BitgetCredentials, bitgetFetch } from '../utils/bitgetSigner';

/**
 * Live price feed + trailing stop logic.
 * - Polls Bitget for current price every N seconds.
 * - Triggers exit when drawdown >= trailingPct.
 */
export function usePriceFeedWithTrailingStop(
  creds: BitgetCredentials | null,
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
    if (!creds) return;

    let cancelled = false;

    const fetchPrice = async () => {
      try {
        // Bitget ticker endpoint (adjust path as needed)
        const res = await bitgetFetch(creds, 'GET', `/api/v2/market/ticker`, { symbol });
        const price = Number(res?.data?.lastPr);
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
  }, [creds, symbol, pollIntervalMs]);

  return { currentPrice, shouldExit, peakPrice, drawdownPct };
}
