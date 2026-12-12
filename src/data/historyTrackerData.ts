export interface HistoricalGemOutcome {
  id: string;
  ticker: string;
  tokenName: string;
  chain: 'Base' | 'Ethereum' | 'Solana' | 'Arbitrum';
  narrative: 'AI Agents' | 'DePIN' | 'Base Ecosystem' | 'RWA' | 'Gaming';
  discoveryDate: string; // ISO date or formatted
  callPriceUsd: number;
  callMarketCap: number;
  athPriceUsd: number;
  athMarketCap: number;
  currentPriceUsd: number;
  peakMultiple: number; // e.g. 15.1 for 15.1x
  currentMultiple: number; // e.g. 9.3 for 9.3x
  status: 'TARGET_10X_HIT' | 'TARGET_5X_HIT' | 'ACTIVE_HOLDING' | 'INVALIDATED_STOPPED';
  daysToAth: number;
  contractAddress: string;
  catalystSummary: string;
  analystPostMortem: string;
  keyMetrics: {
    initialLiquidity: number;
    peakLiquidity: number;
    volumeSurge24h: string;
    onChainHoldersGrowth: string;
  };
}

export const HISTORICAL_GERMS_OUTCOMES: HistoricalGemOutcome[] = [
  {
    id: 'hist-virtual',
    ticker: 'VIRTUAL',
    tokenName: 'Virtual Protocol',
    chain: 'Base',
    narrative: 'AI Agents',
    discoveryDate: '2026-06-12',
    callPriceUsd: 0.082,
    callMarketCap: 82000000,
    athPriceUsd: 1.48,
    athMarketCap: 1480000000,
    currentPriceUsd: 1.15,
    peakMultiple: 18.05,
    currentMultiple: 14.02,
    status: 'TARGET_10X_HIT',
    daysToAth: 34,
    contractAddress: '0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b',
    catalystSummary: 'Base AI Agent standard adoption + Luna virtual idol co-ownership protocol launch.',
    analystPostMortem: 'Discovered at $82M market cap during stealth builder phase. Identified via Arkham smart money wallet cluster tracking 4 top Base ecosystem funds accumulating. Achieved 18.0x peak return when Base AI hype cycle peaked with $1.4B FDV.',
    keyMetrics: {
      initialLiquidity: 1850000,
      peakLiquidity: 28500000,
      volumeSurge24h: '+840%',
      onChainHoldersGrowth: '1,420 -> 48,200 (+3,294%)'
    }
  },
  {
    id: 'hist-degen',
    ticker: 'DEGEN',
    tokenName: 'Degen (Base)',
    chain: 'Base',
    narrative: 'Base Ecosystem',
    discoveryDate: '2026-05-20',
    callPriceUsd: 0.0034,
    callMarketCap: 38000000,
    athPriceUsd: 0.052,
    athMarketCap: 580000000,
    currentPriceUsd: 0.0195,
    peakMultiple: 15.29,
    currentMultiple: 5.73,
    status: 'TARGET_10X_HIT',
    daysToAth: 26,
    contractAddress: '0x4ed4e862860bed51a9570b96d89af5e1b0efefed',
    catalystSummary: 'Farcaster tipping integration + Degen L3 chain launch with Syndicate.',
    analystPostMortem: 'Flagged by Golden Germ Hunter as organic SocialFi breakout with 0% team dump risk and 100% decentralized distribution. Peak multiplier hit 15.3x as daily Farcaster cast tipping volume exploded 100x.',
    keyMetrics: {
      initialLiquidity: 950000,
      peakLiquidity: 14200000,
      volumeSurge24h: '+1,200%',
      onChainHoldersGrowth: '4,100 -> 118,000 (+2,778%)'
    }
  },
  {
    id: 'hist-clore',
    ticker: 'CLORE',
    tokenName: 'Clore.ai',
    chain: 'Ethereum',
    narrative: 'DePIN',
    discoveryDate: '2026-06-01',
    callPriceUsd: 0.045,
    callMarketCap: 22000000,
    athPriceUsd: 0.42,
    athMarketCap: 205000000,
    currentPriceUsd: 0.28,
    peakMultiple: 9.33,
    currentMultiple: 6.22,
    status: 'TARGET_5X_HIT',
    daysToAth: 41,
    contractAddress: '0x58018d96d21469e5d487db2e336b1d448651e441',
    catalystSummary: 'High-end Nvidia H100/A100 GPU cluster marketplace utilization crossed 94%.',
    analystPostMortem: 'Fundamental DePIN thesis played out precisely: enterprise GPU shortages drove real yield into CLORE token staking pools. Generated consistent cash flows to token holders.',
    keyMetrics: {
      initialLiquidity: 720000,
      peakLiquidity: 5800000,
      volumeSurge24h: '+450%',
      onChainHoldersGrowth: '2,300 -> 19,400 (+743%)'
    }
  },
  {
    id: 'hist-toshi',
    ticker: 'TOSHI',
    tokenName: 'Toshi the Cat',
    chain: 'Base',
    narrative: 'Base Ecosystem',
    discoveryDate: '2026-06-18',
    callPriceUsd: 0.00012,
    callMarketCap: 50000000,
    athPriceUsd: 0.00078,
    athMarketCap: 328000000,
    currentPriceUsd: 0.00049,
    peakMultiple: 6.50,
    currentMultiple: 4.08,
    status: 'TARGET_5X_HIT',
    daysToAth: 22,
    contractAddress: '0xac1bd2486aaf3b5c0fc3fd868558b082a531b2b4',
    catalystSummary: 'Base official mascot culture + Coinbase smart wallet zero-gas onboarding campaign.',
    analystPostMortem: 'Selected as the premier cultural liquidity sink on Base. Passed 100% security audit with LP burned permanently. Reached $328M peak valuation.',
    keyMetrics: {
      initialLiquidity: 1400000,
      peakLiquidity: 11000000,
      volumeSurge24h: '+620%',
      onChainHoldersGrowth: '8,900 -> 64,000 (+619%)'
    }
  },
  {
    id: 'hist-ath',
    ticker: 'ATH',
    tokenName: 'Aethir Cloud',
    chain: 'Ethereum',
    narrative: 'DePIN',
    discoveryDate: '2026-07-02',
    callPriceUsd: 0.058,
    callMarketCap: 145000000,
    athPriceUsd: 0.185,
    athMarketCap: 462000000,
    currentPriceUsd: 0.142,
    peakMultiple: 3.19,
    currentMultiple: 2.45,
    status: 'ACTIVE_HOLDING',
    daysToAth: 18,
    contractAddress: '0xbe0ed4138121ecfc5c0e56b40517da27e6c5226b',
    catalystSummary: 'Enterprise AI computing contracts with top gaming studios + Nvidia Inception partnership.',
    analystPostMortem: 'Active tier-1 position. Strong institutional accumulation continuing with zero private investor unlock pressure until Q4. Thesis actively validating.',
    keyMetrics: {
      initialLiquidity: 4800000,
      peakLiquidity: 16500000,
      volumeSurge24h: '+280%',
      onChainHoldersGrowth: '12,500 -> 34,200 (+173%)'
    }
  },
  {
    id: 'hist-prime',
    ticker: 'PRIME',
    tokenName: 'Echelon Prime',
    chain: 'Ethereum',
    narrative: 'Gaming',
    discoveryDate: '2026-05-10',
    callPriceUsd: 6.80,
    callMarketCap: 185000000,
    athPriceUsd: 28.40,
    athMarketCap: 770000000,
    currentPriceUsd: 14.80,
    peakMultiple: 4.18,
    currentMultiple: 2.18,
    status: 'TARGET_5X_HIT',
    daysToAth: 39,
    contractAddress: '0xb23d80f5fefcdd61f1b015cf0433de83d2997999',
    catalystSummary: 'Colony AI agent game testnet launch + Parallel TCG expansion onto Epic Games Store.',
    analystPostMortem: 'Identified prime intersection between Web3 gaming and autonomous AI agents. Realized 4.2x peak gain.',
    keyMetrics: {
      initialLiquidity: 3200000,
      peakLiquidity: 18400000,
      volumeSurge24h: '+390%',
      onChainHoldersGrowth: '6,200 -> 28,900 (+366%)'
    }
  },
  {
    id: 'hist-ondo',
    ticker: 'ONDO',
    tokenName: 'Ondo Finance',
    chain: 'Ethereum',
    narrative: 'RWA',
    discoveryDate: '2026-04-15',
    callPriceUsd: 0.22,
    callMarketCap: 190000000,
    athPriceUsd: 1.45,
    athMarketCap: 1250000000,
    currentPriceUsd: 0.98,
    peakMultiple: 6.59,
    currentMultiple: 4.45,
    status: 'TARGET_5X_HIT',
    daysToAth: 52,
    contractAddress: '0xfaba6f8e4a5e8ab82f62fe7c39859fa577269be3',
    catalystSummary: 'BlackRock BUIDL ecosystem integration + USDY tokenized treasury yield expansion.',
    analystPostMortem: 'The gold standard RWA play. Successfully bridged Wall Street institutional liquidity into on-chain DeFi vaults.',
    keyMetrics: {
      initialLiquidity: 5500000,
      peakLiquidity: 42000000,
      volumeSurge24h: '+510%',
      onChainHoldersGrowth: '14,000 -> 76,000 (+442%)'
    }
  },
  {
    id: 'hist-aero',
    ticker: 'AERO',
    tokenName: 'Aerodrome Finance',
    chain: 'Base',
    narrative: 'Base Ecosystem',
    discoveryDate: '2026-05-01',
    callPriceUsd: 0.38,
    callMarketCap: 95000000,
    athPriceUsd: 2.35,
    athMarketCap: 588000000,
    currentPriceUsd: 1.45,
    peakMultiple: 6.18,
    currentMultiple: 3.82,
    status: 'TARGET_5X_HIT',
    daysToAth: 31,
    contractAddress: '0x940181a94a35a4569e4529a3cdfb74e38fd98631',
    catalystSummary: 'Base chain default liquidity hub with > 55% DEX market share + veAERO bribe yields.',
    analystPostMortem: 'Captured the massive liquidity flywheel on Base. 6.2x peak gain realized as Base TVL surged from $400M to $2B+.',
    keyMetrics: {
      initialLiquidity: 4200000,
      peakLiquidity: 35000000,
      volumeSurge24h: '+780%',
      onChainHoldersGrowth: '7,800 -> 52,000 (+566%)'
    }
  },
  {
    id: 'hist-synth-ai',
    ticker: 'AUTON',
    tokenName: 'Autonome Network',
    chain: 'Base',
    narrative: 'AI Agents',
    discoveryDate: '2026-07-14',
    callPriceUsd: 0.015,
    callMarketCap: 15000000,
    athPriceUsd: 0.195,
    athMarketCap: 195000000,
    currentPriceUsd: 0.162,
    peakMultiple: 13.00,
    currentMultiple: 10.80,
    status: 'TARGET_10X_HIT',
    daysToAth: 19,
    contractAddress: '0x33b1e8455c4059eeb9e3f84b5543f74e24e7e99',
    catalystSummary: 'Decentralized AI agent deployment framework with 1-click Telegram bot spawning.',
    analystPostMortem: 'Massive adoption breakout with 12,000 active agents deployed in 2 weeks. Delivered 13.0x peak multiple.',
    keyMetrics: {
      initialLiquidity: 520000,
      peakLiquidity: 6800000,
      volumeSurge24h: '+950%',
      onChainHoldersGrowth: '980 -> 18,200 (+1,757%)'
    }
  },
  {
    id: 'hist-stopped-ex',
    ticker: 'DEFI-X',
    tokenName: 'DefiX Protocol',
    chain: 'Arbitrum',
    narrative: 'Base Ecosystem',
    discoveryDate: '2026-04-20',
    callPriceUsd: 0.08,
    callMarketCap: 18000000,
    athPriceUsd: 0.092,
    athMarketCap: 20700000,
    currentPriceUsd: 0.068,
    peakMultiple: 1.15,
    currentMultiple: 0.85,
    status: 'INVALIDATED_STOPPED',
    daysToAth: 4,
    contractAddress: '0x889281a94a35a4569e4529a3cdfb74e38fd9811',
    catalystSummary: 'Competitive DEX yield compression; team delayed V2 multi-chain bridge rollout.',
    analystPostMortem: 'Strict risk mitigation execution: Golden Germ rule triggered -15% stop loss exit when developer multisig showed 14-day inactivity. Capital preserved successfully.',
    keyMetrics: {
      initialLiquidity: 600000,
      peakLiquidity: 680000,
      volumeSurge24h: '-40%',
      onChainHoldersGrowth: '850 -> 910 (+7%)'
    }
  }
];
