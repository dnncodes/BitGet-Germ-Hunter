/**
 * Gas Price Estimation Service
 * Provides real-time and mock RPC gas price telemetry for cross-chain DeFi operations (Ethereum, Base, Solana, Arbitrum, BSC, Polygon, Optimism, Avalanche).
 */

export interface GasEstimate {
  chain: string;
  nativeSymbol: string;
  nativePriceUsd: number;
  baseFeeGwei: number;
  priorityFeeGwei: number;
  totalGwei: number;
  gasUnitsSwap: number;
  gasUnitsApprove: number;
  swapFeeNative: number;
  swapFeeUsd: number;
  approveFeeNative: number;
  approveFeeUsd: number;
  confirmationTimeSec: number;
  congestion: 'Low' | 'Moderate' | 'High';
  tier: 'Ultra Low (L2)' | 'Low (Alt L1)' | 'High (Ethereum L1)';
  isLayer2: boolean;
  savingsVsMainnetPct?: number;
  source: string;
  timestamp: number;
}

// Chain gas profiles database
const CHAIN_GAS_PROFILES: Record<string, {
  nativeSymbol: string;
  nativePriceUsd: number;
  baseFeeGwei: number;
  priorityFeeGwei: number;
  gasUnitsSwap: number;
  gasUnitsApprove: number;
  confirmationTimeSec: number;
  congestion: 'Low' | 'Moderate' | 'High';
  tier: 'Ultra Low (L2)' | 'Low (Alt L1)' | 'High (Ethereum L1)';
  isLayer2: boolean;
}> = {
  base: {
    nativeSymbol: 'ETH',
    nativePriceUsd: 2650,
    baseFeeGwei: 0.035,
    priorityFeeGwei: 0.005,
    gasUnitsSwap: 145000,
    gasUnitsApprove: 45000,
    confirmationTimeSec: 2,
    congestion: 'Low',
    tier: 'Ultra Low (L2)',
    isLayer2: true
  },
  ethereum: {
    nativeSymbol: 'ETH',
    nativePriceUsd: 2650,
    baseFeeGwei: 16.5,
    priorityFeeGwei: 1.5,
    gasUnitsSwap: 165000,
    gasUnitsApprove: 48000,
    confirmationTimeSec: 14,
    congestion: 'Moderate',
    tier: 'High (Ethereum L1)',
    isLayer2: false
  },
  arbitrum: {
    nativeSymbol: 'ETH',
    nativePriceUsd: 2650,
    baseFeeGwei: 0.08,
    priorityFeeGwei: 0.01,
    gasUnitsSwap: 180000,
    gasUnitsApprove: 50000,
    confirmationTimeSec: 1,
    congestion: 'Low',
    tier: 'Ultra Low (L2)',
    isLayer2: true
  },
  optimism: {
    nativeSymbol: 'ETH',
    nativePriceUsd: 2650,
    baseFeeGwei: 0.05,
    priorityFeeGwei: 0.01,
    gasUnitsSwap: 155000,
    gasUnitsApprove: 46000,
    confirmationTimeSec: 2,
    congestion: 'Low',
    tier: 'Ultra Low (L2)',
    isLayer2: true
  },
  polygon: {
    nativeSymbol: 'POL',
    nativePriceUsd: 0.42,
    baseFeeGwei: 32.0,
    priorityFeeGwei: 5.0,
    gasUnitsSwap: 150000,
    gasUnitsApprove: 45000,
    confirmationTimeSec: 3,
    congestion: 'Low',
    tier: 'Low (Alt L1)',
    isLayer2: false
  },
  bsc: {
    nativeSymbol: 'BNB',
    nativePriceUsd: 580,
    baseFeeGwei: 3.0,
    priorityFeeGwei: 0.5,
    gasUnitsSwap: 140000,
    gasUnitsApprove: 42000,
    confirmationTimeSec: 3,
    congestion: 'Low',
    tier: 'Low (Alt L1)',
    isLayer2: false
  },
  avalanche: {
    nativeSymbol: 'AVAX',
    nativePriceUsd: 24.5,
    baseFeeGwei: 26.0,
    priorityFeeGwei: 2.0,
    gasUnitsSwap: 160000,
    gasUnitsApprove: 46000,
    confirmationTimeSec: 2,
    congestion: 'Low',
    tier: 'Low (Alt L1)',
    isLayer2: false
  },
  solana: {
    nativeSymbol: 'SOL',
    nativePriceUsd: 146,
    baseFeeGwei: 0.001, // Compute unit proxy
    priorityFeeGwei: 0.0005,
    gasUnitsSwap: 1, // Flat SOL lamport model
    gasUnitsApprove: 0,
    confirmationTimeSec: 1,
    congestion: 'Low',
    tier: 'Ultra Low (L2)',
    isLayer2: false
  }
};

/**
 * Normalizes input chain string to standard key
 */
export function normalizeChainKey(chain: string = 'Base'): string {
  const c = (chain || 'Base').toLowerCase().trim();
  if (c.includes('base')) return 'base';
  if (c.includes('eth') || c.includes('mainnet')) return 'ethereum';
  if (c.includes('arb')) return 'arbitrum';
  if (c.includes('op') || c.includes('optimism')) return 'optimism';
  if (c.includes('polygon') || c.includes('matic')) return 'polygon';
  if (c.includes('bsc') || c.includes('binance') || c.includes('bnb')) return 'bsc';
  if (c.includes('avax') || c.includes('avalanche')) return 'avalanche';
  if (c.includes('sol')) return 'solana';
  return 'base';
}

/**
 * Computes gas estimate details based on chain telemetry
 */
export function calculateGasEstimate(chain: string = 'Base'): GasEstimate {
  const key = normalizeChainKey(chain);
  const profile = CHAIN_GAS_PROFILES[key] || CHAIN_GAS_PROFILES.base;

  // Add subtle dynamic jitter to simulate real-time live network variance (±5%)
  const jitter = 0.95 + (Math.sin(Date.now() / 10000) * 0.05);
  const baseFee = profile.baseFeeGwei * jitter;
  const priorityFee = profile.priorityFeeGwei * jitter;
  const totalGwei = baseFee + priorityFee;

  let swapFeeNative = 0;
  let approveFeeNative = 0;

  if (key === 'solana') {
    // Solana flat lamports transaction fee (~0.00003 SOL)
    swapFeeNative = 0.000035;
    approveFeeNative = 0.0;
  } else {
    // EVM: (Gas Units * Total Gwei) / 1e9 = Native Token Fee
    swapFeeNative = (profile.gasUnitsSwap * totalGwei) / 1e9;
    approveFeeNative = (profile.gasUnitsApprove * totalGwei) / 1e9;
  }

  const swapFeeUsd = swapFeeNative * profile.nativePriceUsd;
  const approveFeeUsd = approveFeeNative * profile.nativePriceUsd;

  // Mainnet comparison benchmark (approx $7.80 standard swap)
  const mainnetSwapUsd = (165000 * 18.0 / 1e9) * 2650;
  const savingsVsMainnetPct = profile.isLayer2 
    ? Math.max(90, Math.round(((mainnetSwapUsd - swapFeeUsd) / mainnetSwapUsd) * 100))
    : undefined;

  return {
    chain: profile.isLayer2 ? `${chain} (L2)` : chain,
    nativeSymbol: profile.nativeSymbol,
    nativePriceUsd: profile.nativePriceUsd,
    baseFeeGwei: Number(baseFee.toFixed(3)),
    priorityFeeGwei: Number(priorityFee.toFixed(3)),
    totalGwei: Number(totalGwei.toFixed(3)),
    gasUnitsSwap: profile.gasUnitsSwap,
    gasUnitsApprove: profile.gasUnitsApprove,
    swapFeeNative: Number(swapFeeNative.toFixed(6)),
    swapFeeUsd: Number(swapFeeUsd.toFixed(swapFeeUsd < 0.01 ? 4 : 2)),
    approveFeeNative: Number(approveFeeNative.toFixed(6)),
    approveFeeUsd: Number(approveFeeUsd.toFixed(approveFeeUsd < 0.01 ? 4 : 2)),
    confirmationTimeSec: profile.confirmationTimeSec,
    congestion: profile.congestion,
    tier: profile.tier,
    isLayer2: profile.isLayer2,
    savingsVsMainnetPct,
    source: 'EIP-1559 RPC Oracle (Mock Service)',
    timestamp: Date.now()
  };
}

/**
 * Service API caller: fetches gas price telemetry from server API with local client fallback
 */
export async function getEstimatedGasFee(chain: string = 'Base'): Promise<GasEstimate> {
  try {
    const res = await fetch(`/api/gas-estimate?chain=${encodeURIComponent(chain)}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.estimate) {
        return data.estimate;
      }
    }
  } catch (err) {
    // Graceful fallback to client-side calculator
  }

  return calculateGasEstimate(chain);
}
