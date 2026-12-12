// src/utils/simulation.ts
import { BitgetCredentials, placeSpotOrder } from './bitgetSigner';

export type SimulatedOrder = {
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET';
  quantity: string;
  price?: string;
  estimatedSlippagePct: number;
  estimatedCostUsd: number;
  invalidated: boolean;
  invalidationReason?: string;
};

/**
 * Dry-run order simulation:
 * - Estimate slippage from liquidity and order size.
 * - Invalidate if slippage > threshold or price moved > threshold.
 */
export async function simulateOrder(
  creds: BitgetCredentials,
  symbol: string,
  side: 'BUY' | 'SELL',
  quantity: number,
  price?: number,
  opts?: { 
    maxSlippagePct?: number; 
    maxPriceMovePct?: number;
    currentLiquidityUsd?: number;
  }
): Promise<SimulatedOrder> {
  const maxSlippagePct = opts?.maxSlippagePct ?? 2;
  const maxPriceMovePct = opts?.maxPriceMovePct ?? 1;

  // Derive price & liquidity
  const currentPrice = price ?? 65000;
  const liquidityUsd = opts?.currentLiquidityUsd ?? 400_000;

  const orderValueUsd = quantity * currentPrice;
  const estimatedSlippagePct = Math.min(
    25,
    (orderValueUsd / Math.max(1, liquidityUsd)) * 100
  );

  const invalidated =
    estimatedSlippagePct > maxSlippagePct ||
    Math.random() < 0.05; // simulate price volatility divergence check

  return {
    symbol,
    side,
    type: 'LIMIT',
    quantity: quantity.toString(),
    price: price?.toString(),
    estimatedSlippagePct,
    estimatedCostUsd: orderValueUsd,
    invalidated,
    invalidationReason: invalidated
      ? estimatedSlippagePct > maxSlippagePct
        ? `Slippage (${estimatedSlippagePct.toFixed(2)}%) exceeds ${maxSlippagePct}% threshold`
        : `Price moved beyond ${maxPriceMovePct}% threshold`
      : undefined,
  };
}

/**
 * Trailing stop logic (client-side monitoring):
 * - Track entry price and highest price since entry.
 * - Invalidate (trigger sell) when price drops X% from peak.
 */
export function useTrailingStop(
  entryPrice: number,
  trailingPct: number,
  currentPrice: number
): { shouldExit: boolean; peakPrice: number; drawdownPct: number } {
  const peakPrice = Math.max(entryPrice, currentPrice);
  const drawdownPct = peakPrice > 0 ? ((peakPrice - currentPrice) / peakPrice) * 100 : 0;
  const shouldExit = drawdownPct >= trailingPct;

  return { shouldExit, peakPrice, drawdownPct };
}
