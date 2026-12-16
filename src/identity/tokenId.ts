/**
 * Compound token identity: CHAIN + CONTRACT (or canonical native-asset id).
 * Symbols are never identifiers. Multiple unrelated tokens share tickers.
 *
 * Chain ids use CAIP-2 style namespaces: "eip155:8453" (Base), "solana:<genesis>", etc.
 */

export type TokenKind = 'CONTRACT' | 'NATIVE';

export interface TokenId {
  chainId: string;
  kind: TokenKind;
  /** Contract address (lower-cased for EVM; case-preserved for Solana/base58). Null for NATIVE. */
  contract: string | null;
  /** Canonical key: "<chainId>/<contract>" or "<chainId>/native". */
  key: string;
}

const EVM_CHAIN = /^eip155:\d+$/;
const EVM_ADDR = /^0x[0-9a-fA-F]{40}$/;
const SOLANA_CHAIN = /^solana:[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BASE58_ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type TokenIdResult = { ok: true; id: TokenId } | { ok: false; error: string };

export function makeTokenId(chainId: string, contract: string | null): TokenIdResult {
  if (!EVM_CHAIN.test(chainId) && !SOLANA_CHAIN.test(chainId)) {
    return { ok: false, error: `unsupported or non-CAIP-2 chain id: ${chainId}` };
  }
  if (contract === null) {
    return { ok: true, id: { chainId, kind: 'NATIVE', contract: null, key: `${chainId}/native` } };
  }
  if (EVM_CHAIN.test(chainId)) {
    if (!EVM_ADDR.test(contract)) return { ok: false, error: 'invalid EVM contract address' };
    const c = contract.toLowerCase();
    return { ok: true, id: { chainId, kind: 'CONTRACT', contract: c, key: `${chainId}/${c}` } };
  }
  if (!BASE58_ADDR.test(contract)) return { ok: false, error: 'invalid Solana mint address' };
  return { ok: true, id: { chainId, kind: 'CONTRACT', contract, key: `${chainId}/${contract}` } };
}

/**
 * Groups candidates that share a ticker but not an identity. Such groups are impersonation/duplicate
 * RISKS: the UI must show them as ambiguous, never merge them, and never rank by ticker.
 */
export function findSymbolCollisions<T extends { symbol: string; id: TokenId }>(
  items: T[]
): Map<string, T[]> {
  const bySymbol = new Map<string, T[]>();
  for (const it of items) {
    const sym = it.symbol.toUpperCase();
    const list = bySymbol.get(sym) ?? [];
    list.push(it);
    bySymbol.set(sym, list);
  }
  const collisions = new Map<string, T[]>();
  for (const [sym, list] of bySymbol) {
    const distinct = new Set(list.map((i) => i.id.key));
    if (distinct.size > 1) collisions.set(sym, list);
  }
  return collisions;
}
