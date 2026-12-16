/**
 * Chain capability registry. Every capability defaults to UNVERIFIED. A capability becomes
 * VERIFIED only through an explicit, dated, sourced verification record. The UI gates actions on
 * these flags; it never assumes a feature from the chain family.
 */

export const CAPABILITIES = [
  'WALLET_CONNECT',
  'ADDRESS_READ',
  'BALANCE_READ',
  'TOKEN_DISCOVERY',
  'PRICE_DATA',
  'HISTORICAL_DATA',
  'DEX_DISCOVERY',
  'SWAP_QUOTE',
  'TRANSACTION_SIMULATION',
  'TRANSACTION_SIGNING',
  'TRANSACTION_BROADCAST',
  'CROSS_CHAIN_ROUTING',
] as const;

export type Capability = (typeof CAPABILITIES)[number];
export type CapabilityStatus = 'VERIFIED' | 'UNVERIFIED' | 'UNSUPPORTED';

export interface Verification {
  capability: Capability;
  status: CapabilityStatus;
  source: string; // URL or document id
  verifiedAt: string; // ISO-8601 UTC
}

export type WalletAdapter =
  | 'EVM_INJECTED'
  | 'WALLETCONNECT'
  | 'SOLANA_ADAPTER'
  | 'TON_CONNECT'
  | 'BITCOIN_COMPATIBLE'
  | 'TRON_COMPATIBLE'
  | 'NONE_VERIFIED';

export interface ChainEntry {
  chainId: string; // CAIP-2
  name: string;
  nativeAsset: string;
  adapter: WalletAdapter;
  capabilities: Record<Capability, CapabilityStatus>;
  verifications: Verification[];
}

export function emptyCapabilities(): Record<Capability, CapabilityStatus> {
  return Object.fromEntries(CAPABILITIES.map((c) => [c, 'UNVERIFIED'])) as Record<
    Capability,
    CapabilityStatus
  >;
}

/** Applies verification records. Later records for the same capability supersede earlier ones. */
export function applyVerifications(chain: ChainEntry): ChainEntry {
  const caps = emptyCapabilities();
  const sorted = [...chain.verifications].sort((a, b) => a.verifiedAt.localeCompare(b.verifiedAt));
  for (const v of sorted) {
    if (!v.source) continue; // a verification without a source does not count
    caps[v.capability] = v.status;
  }
  return { ...chain, capabilities: caps };
}

/**
 * A buy action is offered only when a verified swap quote AND verified signing exist.
 * Discovery or balance visibility alone never enables trading.
 */
export function canOfferBuy(chain: ChainEntry): boolean {
  // Derive from sourced verification records only; a raw `capabilities` value is not evidence.
  const caps = applyVerifications(chain).capabilities;
  return (
    caps.SWAP_QUOTE === 'VERIFIED' &&
    caps.TRANSACTION_SIGNING === 'VERIFIED' &&
    caps.TRANSACTION_BROADCAST === 'VERIFIED'
  );
}

/**
 * Initial registry. Only the adapter FAMILY is recorded here, from the official sources cited in
 * the audit. Every capability starts UNVERIFIED. Chain membership in Bitget Wallet is NOT assumed:
 * the public sources disagree, so each entry needs a verification record before use.
 */
export const INITIAL_CHAINS: ChainEntry[] = [
  { chainId: 'eip155:1', name: 'Ethereum', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:8453', name: 'Base', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:56', name: 'BNB Chain', nativeAsset: 'BNB', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:137', name: 'Polygon', nativeAsset: 'POL', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:42161', name: 'Arbitrum One', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:10', name: 'OP Mainnet', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d', name: 'Solana', nativeAsset: 'SOL', adapter: 'SOLANA_ADAPTER', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:324', name: 'zkSync Era', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
  { chainId: 'eip155:2818', name: 'Morph', nativeAsset: 'ETH', adapter: 'EVM_INJECTED', capabilities: emptyCapabilities(), verifications: [] },
];
