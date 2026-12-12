import { TelegramAlphaPost } from '../types';

export const VETTED_CHANNELS = [
  {
    name: "Crypto Signal Radar",
    handle: "@crypto_signalradar",
    url: "https://t.me/crypto_signalradar",
    description: "Whale tracker, on-chain smart money alerts, DEX volume spikes & CEX listing leaks.",
    badge: "On-Chain Alpha",
    followers: "184K"
  },
  {
    name: "Coingraph News",
    handle: "@CoingraphNews",
    url: "https://t.me/CoingraphNews",
    description: "Fast-breaking crypto market updates, VC funding rounds, testnet metrics and fundamental shifts.",
    badge: "News & Fundamentals",
    followers: "320K"
  },
  {
    name: "Just Alpha",
    handle: "@just",
    url: "https://t.me/just",
    description: "Unfiltered DeFi narrative shifts, liquidity migrations, and stealth presale vetting.",
    badge: "DeFi & Narratives",
    followers: "95K"
  },
  {
    name: "SMPL App",
    handle: "@smpl_app",
    url: "https://t.me/smpl_app",
    description: "Institutional RWA adoption, tokenized treasury protocols & compliant DeFi infrastructure.",
    badge: "RWA & Institutional",
    followers: "142K"
  },
  {
    name: "Bitget Wallet Announcements",
    handle: "@Bitget_Wallet_Announcement",
    url: "https://t.me/Bitget_Wallet_Announcement",
    description: "Official listing schedules, gasless token swap campaigns, and launchpool discoveries.",
    badge: "CEX & Wallet Alpha",
    followers: "410K"
  },
  {
    name: "Blum Trading",
    handle: "@blumtrading",
    url: "https://t.me/blumtrading",
    description: "Community trading signals, high-yield liquidity mining pools, and upcoming Tier-1 token listings.",
    badge: "Trading & Yield",
    followers: "590K"
  }
];

export const TELEGRAM_ALPHA_FEED: TelegramAlphaPost[] = [
  {
    id: "tg-1",
    channel: "Crypto Signal Radar",
    channel_url: "https://t.me/crypto_signalradar",
    date: "14 mins ago",
    title: "$SMESH Smart Money Accumulation Alert (Base)",
    category: "Whale Movement",
    sentiment: "Very Bullish",
    content: "🚨 #WHALE_ALERT: 19 tagged smart money wallets (Nansen top 500 DEX traders) accumulated 4.2M $SMESH ($178k) over the last 18 hours on Base Aerodrome/Uniswap. Average entry: $0.0418. Zero dev dump. Staking contract deployment detected.",
    tags: ["$SMESH", "Base", "SmartMoney", "AI Agents"]
  },
  {
    id: "tg-2",
    channel: "Coingraph News",
    channel_url: "https://t.me/CoingraphNews",
    date: "1 hour ago",
    title: "AI Swarm Consensus Protocol Sentient Mesh Completes Testnet v2",
    category: "Narrative Shift",
    sentiment: "Bullish",
    content: "Sentient Mesh ($SMESH) completed its final v2 stress-test achieving 100k TPS on peer micro-agent settlement. Staking and revenue share launch confirmed for Sept 2. Backed by Delphi Digital and Polychain alumni.",
    tags: ["$SMESH", "AI", "DelphiDigital", "Mainnet"]
  },
  {
    id: "tg-3",
    channel: "SMPL App",
    channel_url: "https://t.me/smpl_app",
    date: "3 hours ago",
    title: "Institutional RWA Expansion: Nexus Yield ($NXUSD) Hits $40M Committed TVL",
    category: "VC Backing",
    sentiment: "Very Bullish",
    content: "Nexus RWA protocol ($NXUSD) on Arbitrum surpassed $40M in institutional private credit liquidity backed by maritime trade financing. Real yield fee switch generated $120k in automated buybacks this week.",
    tags: ["$NXUSD", "RWA", "Arbitrum", "RealYield"]
  },
  {
    id: "tg-4",
    channel: "Bitget Wallet Announcements",
    channel_url: "https://t.me/Bitget_Wallet_Announcement",
    date: "5 hours ago",
    title: "DePIN & AI Infrastructure Spotlight: HyperDePIN ($HYPR)",
    category: "Listing Rumor",
    sentiment: "Bullish",
    content: "⚡️ DePIN Spotlight: Bitget Wallet is launching a 0-gas swap event for $HYPR on Solana. 12,000 active GPU nodes live on mainnet test clustering. Stay tuned for upcoming Launchpool campaign announcements.",
    tags: ["$HYPR", "Solana", "DePIN", "Bitget"]
  },
  {
    id: "tg-5",
    channel: "Blum Trading",
    channel_url: "https://t.me/blumtrading",
    date: "8 hours ago",
    title: "Arbitrum RWA Farming Pools: Nexus ($NXUSD) Offering 28% APR",
    category: "Whale Movement",
    sentiment: "Bullish",
    content: "Camelot DEX LP farming incentives for NXUSD/USDC are yielding 28% APR with zero impermanent loss. Institutional whales bridging funds from Ethereum mainnet to Arbitrum.",
    tags: ["$NXUSD", "Camelot", "YieldFarming", "Arbitrum"]
  },
  {
    id: "tg-6",
    channel: "Just Alpha",
    channel_url: "https://t.me/just",
    date: "12 hours ago",
    title: "Solana DePIN Compute Surge Ahead of Breakpoint",
    category: "Airdrop/Testnet",
    sentiment: "Bullish",
    content: "Solana Breakpoint hype is centering on decentralized physical infrastructure networks. $HYPR hash rate is up +65% MoM with Stanford founding team. Expect major tier-1 exchange liquidity announcements in late August.",
    tags: ["$HYPR", "Solana", "Breakpoint", "Compute"]
  }
];
