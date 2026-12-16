/**
 * Beginner budget calculator ($100 mode). Deterministic. Every cost input must be supplied by the caller
 * from a verified source; nothing is defaulted, so an unknown fee yields CANNOT_EVALUATE, not a guess.
 */

export interface BudgetInputs {
  budgetUsd: number;
  midPriceUsd: number;
  /** Exchange minimum order in USD. Null means unknown → CANNOT_EVALUATE. */
  minOrderUsd: number | null;
  /** Quantity precision (decimal places). Lots are floored to 10^-precision. */
  quantityPrecision: number;
  takerFeeRate: number | null; // e.g. 0.001 = 0.1%
  /** Quoted spread in basis points (from the order book). */
  spreadBps: number | null;
  /** Expected slippage fraction for this size (from buyFill / capacity analysis). */
  slippage: number | null;
}

export type BudgetStatus = 'OK' | 'BELOW_MINIMUM' | 'CANNOT_EVALUATE';

export interface Scenario {
  move: number; // hypothetical price change, e.g. -0.2
  exitPriceUsd: number;
  pnlUsd: number;
}

export interface BudgetPlan {
  status: BudgetStatus;
  reason?: string;
  quantity?: number;
  fillPriceUsd?: number;
  costUsd?: number;
  remainingCashUsd?: number;
  breakEvenExitPriceUsd?: number;
  scenarios?: Scenario[];
}

export const SCENARIO_MOVES = [-0.5, -0.3, -0.2, -0.1, -0.05, 0.1, 0.2, 0.5, 1.0];

export function planBeginnerBuy(i: BudgetInputs): BudgetPlan {
  if (!(i.midPriceUsd > 0) || !(i.budgetUsd > 0)) {
    return { status: 'CANNOT_EVALUATE', reason: 'budget and price must be positive' };
  }
  if (i.takerFeeRate === null || !(i.takerFeeRate >= 0 && i.takerFeeRate < 1)) {
    return { status: 'CANNOT_EVALUATE', reason: 'taker fee not verified' };
  }
  if (i.spreadBps === null || i.spreadBps < 0) {
    return { status: 'CANNOT_EVALUATE', reason: 'spread not measured' };
  }
  if (i.slippage === null || i.slippage < 0) {
    return { status: 'CANNOT_EVALUATE', reason: 'slippage not measured' };
  }
  if (i.minOrderUsd === null) {
    return { status: 'CANNOT_EVALUATE', reason: 'exchange minimum order unknown' };
  }
  if (i.budgetUsd < i.minOrderUsd) {
    return { status: 'BELOW_MINIMUM', reason: `budget $${i.budgetUsd} is below the $${i.minOrderUsd} minimum` };
  }

  const halfSpread = i.spreadBps / 10_000 / 2;
  const slip = i.slippage;
  const fillPrice = i.midPriceUsd * (1 + halfSpread + slip);
  const step = Math.pow(10, -i.quantityPrecision);
  // Size so that the all-in cost (fill × qty × (1 + fee)) fits inside the budget.
  const rawQty = i.budgetUsd / (fillPrice * (1 + i.takerFeeRate));
  const quantity = Math.floor(rawQty / step + 1e-9) * step;
  if (!(quantity > 0)) {
    return { status: 'BELOW_MINIMUM', reason: 'budget cannot buy one lot at this precision' };
  }
  const costUsd = quantity * fillPrice * (1 + i.takerFeeRate);
  if (costUsd < i.minOrderUsd) {
    return { status: 'BELOW_MINIMUM', reason: 'lot-rounded order is below the exchange minimum' };
  }

  // Exit: sell at the same fee rate and the same spread/slippage. Break-even is where proceeds equal cost.
  const exitFactor = (1 - halfSpread - slip) * (1 - i.takerFeeRate);
  const breakEvenExitPriceUsd = (fillPrice * (1 + i.takerFeeRate)) / exitFactor;

  const scenarios: Scenario[] = SCENARIO_MOVES.map((move) => {
    const exitPriceUsd = i.midPriceUsd * (1 + move);
    const proceeds = quantity * exitPriceUsd * exitFactor;
    return { move, exitPriceUsd, pnlUsd: proceeds - costUsd };
  });

  return {
    status: 'OK',
    quantity,
    fillPriceUsd: fillPrice,
    costUsd,
    remainingCashUsd: i.budgetUsd - costUsd,
    breakEvenExitPriceUsd,
    scenarios,
  };
}
