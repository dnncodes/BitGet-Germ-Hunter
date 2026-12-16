/**
 * Portfolio cost basis and P&L. Average-cost method, with transfers excluded from trading P&L and
 * deduplicated so a wallet→exchange move is not counted twice.
 */

export interface LedgerEntry {
  kind: 'TRADE' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  /** Shared identifier for both legs of an internal transfer. Required for transfers. */
  transferId?: string;
  venue: string; // e.g. "bitget:spot" or "chain:eip155:8453:0xabc"
  side?: 'BUY' | 'SELL'; // trades only
  quantity: number;
  priceUsd?: number; // trades only
  feeUsd?: number;
  timestamp: string; // ISO-8601 UTC
}

export interface Position {
  quantity: number;
  averageCostUsd: number | null;
  realizedPnlUsd: number;
  /** Quantity held per venue; transfers move quantity between venues without changing the total. */
  byVenue: Record<string, number>;
  warnings: string[];
}

const EPS = 1e-9;

export function computePosition(entries: LedgerEntry[]): Position {
  const warnings: string[] = [];
  const seenTransfers = new Set<string>();
  let qty = 0;
  let cost = 0; // total cost basis in USD for `qty`
  let realized = 0;
  const byVenue: Record<string, number> = {};
  const sorted = [...entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  for (const e of sorted) {
    if (e.kind === 'TRANSFER_IN' || e.kind === 'TRANSFER_OUT') {
      if (!e.transferId) {
        warnings.push(`transfer without id at ${e.timestamp}: excluded to avoid double counting`);
        continue;
      }
      // Each leg (out and in) is recorded exactly once. Repeats of the same leg are skipped.
      const legKey = `${e.transferId}|${e.kind}`;
      if (seenTransfers.has(legKey)) continue;
      seenTransfers.add(legKey);
      const sign = e.kind === 'TRANSFER_IN' ? 1 : -1;
      byVenue[e.venue] = (byVenue[e.venue] ?? 0) + sign * e.quantity;
      continue;
    }
    if (e.priceUsd === undefined || !(e.priceUsd > 0) || !(e.quantity > 0)) {
      warnings.push(`trade with invalid price or quantity at ${e.timestamp}`);
      continue;
    }
    const fee = e.feeUsd ?? 0;
    if (e.side === 'BUY') {
      qty += e.quantity;
      cost += e.quantity * e.priceUsd + fee;
      byVenue[e.venue] = (byVenue[e.venue] ?? 0) + e.quantity;
    } else {
      if (qty <= 0) {
        warnings.push(`sell with no position at ${e.timestamp}`);
        continue;
      }
      if (e.quantity > qty + EPS) {
        warnings.push(`oversell of ${e.quantity - qty} truncated to held quantity at ${e.timestamp}`);
      }
      const sellQty = Math.min(e.quantity, qty);
      const avg = cost / qty;
      // Charge only the share of the fee that corresponds to the quantity actually sold.
      const proratedFee = e.quantity > 0 ? fee * (sellQty / e.quantity) : 0;
      realized += sellQty * (e.priceUsd - avg) - proratedFee;
      cost -= avg * sellQty;
      qty -= sellQty;
      // Snap float residue after a full exit so the position is exactly flat.
      if (Math.abs(qty) < EPS) {
        qty = 0;
        cost = 0;
      }
      byVenue[e.venue] = (byVenue[e.venue] ?? 0) - sellQty;
      if (byVenue[e.venue] < -EPS) {
        warnings.push(`venue ${e.venue} balance went negative at ${e.timestamp}; check transfer records`);
      }
    }
  }
  return {
    quantity: qty,
    averageCostUsd: qty > 0 ? cost / qty : null,
    realizedPnlUsd: realized,
    byVenue,
    warnings,
  };
}

/** Unrealized P&L at a mark price. Null when the mark is missing (never assumes a price). */
export function unrealizedPnl(pos: Position, markPriceUsd: number | null): number | null {
  if (markPriceUsd === null || !(markPriceUsd > 0) || pos.averageCostUsd === null) return null;
  return pos.quantity * (markPriceUsd - pos.averageCostUsd);
}
