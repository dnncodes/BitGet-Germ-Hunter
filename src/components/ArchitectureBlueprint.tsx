import React, { useState } from 'react';
import { copyToClipboardSafe } from '../utils/clipboard';
import { 
  Terminal, 
  Copy, 
  Check, 
  Layers, 
  Server, 
  Database, 
  Cpu, 
  Sliders, 
  Send, 
  ShieldCheck, 
  TrendingUp, 
  Zap, 
  Radio, 
  FileCode2 
} from 'lucide-react';

export const ArchitectureBlueprint: React.FC = () => {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  // Rubric calculator state
  const [narrativeScore, setNarrativeScore] = useState<number>(90); // 20% weight
  const [catalystScore, setCatalystScore] = useState<number>(95);   // 25% weight
  const [smartMoneyScore, setSmartMoneyScore] = useState<number>(92); // 25% weight
  const [tokenomicsScore, setTokenomicsScore] = useState<number>(88); // 20% weight
  const [taScore, setTaScore] = useState<number>(85);               // 10% weight

  const totalWeightedScore = Number((
    (narrativeScore * 0.20) +
    (catalystScore * 0.25) +
    (smartMoneyScore * 0.25) +
    (tokenomicsScore * 0.20) +
    (taScore * 0.10)
  ).toFixed(1));

  const isPassing = totalWeightedScore >= 80;

  const copyCode = async (text: string, sectionKey: string) => {
    await copyToClipboardSafe(text);
    setCopiedSection(sectionKey);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const telegramScraperCode = `"""
Golden Germ Hunter v3.0 - Telegram Alpha Channel Scraper
Uses Telethon async client with keyword filtering, channel auto-tagging, and webhook alerts.
"""
import os
import re
import asyncio
from telethon import TelegramClient, events
from typing import List, Dict

API_ID = int(os.getenv("TELEGRAM_API_ID", "1234567"))
API_HASH = os.getenv("TELEGRAM_API_HASH", "your_api_hash_here")
BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "your_bot_token")

MONITORED_CHANNELS = [
    {"handle": "crypto_signalradar", "name": "Crypto Signal Radar"},
    {"handle": "CoingraphNews", "name": "Coingraph News"},
    {"handle": "Bitget_Wallet_Announcement", "name": "Bitget Wallet Announcements"},
    {"handle": "smpl_app", "name": "SMPL Alpha Digest"},
    {"handle": "blumtrading", "name": "Blum Trading Insights"},
    {"handle": "just", "name": "Just Crypto Elite"}
]

ALPHA_KEYWORDS = [
    "listing", "partnership", "accumulation", "whale", "smart money", 
    "gem", "alpha", "mainnet", "seed round", "airdrop", "breakout"
]

TICKER_REGEX = re.compile(r'\\$([A-Z0-9]{2,10})\\b')
CONTRACT_REGEX = re.compile(r'\\b(0x[a-fA-F0-9]{40})\\b')

client = TelegramClient('alpha_hunter_session', API_ID, API_HASH)

@client.on(events.NewMessage(chats=[ch["handle"] for ch in MONITORED_CHANNELS]))
async def handle_new_alpha(event):
    message_text = event.raw_text
    channel = await event.get_chat()
    channel_username = getattr(channel, 'username', 'Unknown')
    
    # 1. Match Keywords
    found_keywords = [kw for kw in ALPHA_KEYWORDS if kw.lower() in message_text.lower()]
    
    if found_keywords:
        tickers = TICKER_REGEX.findall(message_text)
        contracts = CONTRACT_REGEX.findall(message_text)
        
        print(f"🔥 [ALPHA DETECTED] Channel: @{channel_username}")
        print(f"Keywords: {found_keywords} | Tickers: {tickers} | CAs: {contracts}")
        
        # Dispatch to Evaluation Engine
        await trigger_dexscreener_audit(tickers, contracts, channel_username, message_text)

async def trigger_dexscreener_audit(tickers: List[str], contracts: List[str], channel: str, raw_text: str):
    # Sends payload to FastAPI / Celery pipeline
    pass

if __name__ == '__main__':
    print("🚀 Golden Germ Telegram Surveillance Node Started...")
    client.start()
    client.run_until_disconnected()
`;

  const dexscreenerScannerCode = `"""
DexScreener & On-Chain Quantitative Scanner
Validates Market Cap <= $200M, Liquidity >= $500k, and verifies Smart Money Signals.
"""
import requests
import asyncio
from typing import Optional, Dict

DEXSCREENER_API = "https://api.dexscreener.com/latest/dex/tokens/"

def scan_token_onchain(contract_or_ticker: str) -> Optional[Dict]:
    url = f"{DEXSCREENER_API}{contract_or_ticker}"
    res = requests.get(url, timeout=10)
    
    if res.status_code != 200:
        return None
        
    data = res.json()
    pairs = data.get("pairs", [])
    if not pairs:
        return None
        
    # Sort pairs by highest liquidity
    top_pair = max(pairs, key=lambda p: float(p.get("liquidity", {}).get("usd", 0) or 0))
    
    market_cap = float(top_pair.get("marketCap", 0) or top_pair.get("fdv", 0) or 0)
    liquidity_usd = float(top_pair.get("liquidity", {}).get("usd", 0) or 0)
    price_usd = float(top_pair.get("priceUsd", 0) or 0)
    volume_24h = float(top_pair.get("volume", {}).get("h24", 0) or 0)
    chain_id = top_pair.get("chainId", "ethereum")
    
    # --- BRUTAL ELIMINATION RULES ---
    # Rule 1: Market Cap Ceiling <= $200M
    if market_cap > 200_000_000 or market_cap == 0:
        print(f"❌ ELIMINATED: Market Cap \${market_cap:,.0f} exceeds \$200M ceiling.")
        return None
        
    # Rule 2: Liquidity Floor >= $500k
    if liquidity_usd < 500_000:
        print(f"❌ ELIMINATED: Liquidity \${liquidity_usd:,.0f} below \$500k floor.")
        return None
        
    print(f"✅ PASSED ZERO-TOLERANCE FILTERS: \${top_pair.get('baseToken', {}).get('symbol')}")
    return {
        "ticker": top_pair.get("baseToken", {}).get("symbol"),
        "name": top_pair.get("baseToken", {}).get("name"),
        "contract": top_pair.get("baseToken", {}).get("address"),
        "chain": chain_id,
        "price": price_usd,
        "market_cap": market_cap,
        "liquidity": liquidity_usd,
        "volume_24h": volume_24h,
        "pair_address": top_pair.get("pairAddress")
    }
`;

  return (
    <div className="space-y-4 font-mono">
      
      {/* Header Banner */}
      <div className="bg-[#121212] border border-[#D4AF37] p-5 shadow-xl">
        <div className="flex items-center space-x-2 text-[#D4AF37] text-[10px] font-bold uppercase tracking-wider mb-1.5">
          <Server className="w-3.5 h-3.5" />
          <span>SENIOR DEV ARCHITECTURE & ENGINE SPECIFICATION</span>
        </div>
        <h2 className="text-xl font-bold text-white font-sans tracking-tight">
          How to Deploy as a High-Throughput Autonomous Web App
        </h2>
        <p className="text-xs text-gray-400 mt-1 font-mono">
          Full stack blueprint combining live DEX indexing, Firebase Firestore persistence, Cloud Functions v2 scheduling, and Google Gemini structured JSON evaluation.
        </p>

        {/* 5 Stack Blocks */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mt-4 text-xs">
          <div className="bg-black p-3 border border-[#333]">
            <div className="text-[#D4AF37] font-bold text-[10px] uppercase mb-1">1. BACKEND</div>
            <div className="text-white font-bold text-xs">Express + Functions v2</div>
            <div className="text-gray-400 text-[10px] mt-0.5">Google Cloud scheduled 15m workers & server proxy</div>
          </div>

          <div className="bg-black p-3 border border-[#333]">
            <div className="text-blue-400 font-bold text-[10px] uppercase mb-1">2. DATA APIS</div>
            <div className="text-white font-bold text-xs">DexScreener + GoPlus</div>
            <div className="text-gray-400 text-[10px] mt-0.5">GeckoTerminal pools, Bitget Spot V2 & contract audits</div>
          </div>

          <div className="bg-black p-3 border border-[#333]">
            <div className="text-[#00FF41] font-bold text-[10px] uppercase mb-1">3. PERSISTENCE</div>
            <div className="text-white font-bold text-xs">Firebase Firestore</div>
            <div className="text-gray-400 text-[10px] mt-0.5">TTL scan runs, snapshots, watchlists & audit rules</div>
          </div>

          <div className="bg-black p-3 border border-[#333]">
            <div className="text-purple-400 font-bold text-[10px] uppercase mb-1">4. FRONTEND</div>
            <div className="text-white font-bold text-xs">React + D3.js</div>
            <div className="text-gray-400 text-[10px] mt-0.5">Live TTL guard, provenance matrix & Firebase Auth</div>
          </div>

          <div className="bg-black p-3 border border-[#333]">
            <div className="text-[#D4AF37] font-bold text-[10px] uppercase mb-1">5. LLM LAYER</div>
            <div className="text-white font-bold text-xs">Google Gemini API</div>
            <div className="text-gray-400 text-[10px] mt-0.5">Strict JSON schema grounding & post-gen guardrails</div>
          </div>
        </div>
      </div>

      {/* Interactive Scoring Rubric Engine */}
      <div className="bg-[#121212] border border-[#333] p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#222] pb-3 mb-4">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-[#D4AF37]" />
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                GOLDEN GERM SCORING RUBRIC MATRIX (MIN 80 / 100 TO PASS)
              </h3>
              <p className="text-[10px] text-gray-400">
                Formula: <code className="text-[#D4AF37]">Score = Narrative(20%) + Catalyst(25%) + Smart Money(25%) + Tokenomics(20%) + TA(10%)</code>
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[9px] text-gray-500 uppercase">WEIGHTED SCORE</div>
            <div className={`text-2xl font-black ${isPassing ? 'text-[#00FF41]' : 'text-red-400'}`}>
              {totalWeightedScore} / 100
            </div>
            <span className={`text-[9px] px-1.5 py-0.2 font-bold ${isPassing ? 'bg-[#00FF41]/20 text-[#00FF41]' : 'bg-red-500/20 text-red-400'}`}>
              {isPassing ? 'PASSED GOLDEN GERM THRESHOLD' : 'FAILED (<80 SCORE)'}
            </span>
          </div>
        </div>

        {/* Sliders Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          
          <div className="bg-black p-3 border border-[#222]">
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-gray-400">NARRATIVE (20%)</span>
              <span className="text-[#D4AF37] font-bold">{narrativeScore}/100</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={narrativeScore}
              onChange={(e) => setNarrativeScore(Number(e.target.value))}
              className="w-full accent-[#D4AF37]"
            />
            <div className="text-[9px] text-gray-500 mt-1">Weight: {(narrativeScore * 0.20).toFixed(1)} pts</div>
          </div>

          <div className="bg-black p-3 border border-[#222]">
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-gray-400">CATALYST 60D (25%)</span>
              <span className="text-[#00FF41] font-bold">{catalystScore}/100</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={catalystScore}
              onChange={(e) => setCatalystScore(Number(e.target.value))}
              className="w-full accent-[#00FF41]"
            />
            <div className="text-[9px] text-gray-500 mt-1">Weight: {(catalystScore * 0.25).toFixed(1)} pts</div>
          </div>

          <div className="bg-black p-3 border border-[#222]">
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-gray-400">SMART MONEY (25%)</span>
              <span className="text-[#00FF41] font-bold">{smartMoneyScore}/100</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={smartMoneyScore}
              onChange={(e) => setSmartMoneyScore(Number(e.target.value))}
              className="w-full accent-[#00FF41]"
            />
            <div className="text-[9px] text-gray-500 mt-1">Weight: {(smartMoneyScore * 0.25).toFixed(1)} pts</div>
          </div>

          <div className="bg-black p-3 border border-[#222]">
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-gray-400">TOKENOMICS (20%)</span>
              <span className="text-purple-400 font-bold">{tokenomicsScore}/100</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={tokenomicsScore}
              onChange={(e) => setTokenomicsScore(Number(e.target.value))}
              className="w-full accent-purple-400"
            />
            <div className="text-[9px] text-gray-500 mt-1">Weight: {(tokenomicsScore * 0.20).toFixed(1)} pts</div>
          </div>

          <div className="bg-black p-3 border border-[#222]">
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-gray-400">TECH ANALYSIS (10%)</span>
              <span className="text-blue-400 font-bold">{taScore}/100</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={taScore}
              onChange={(e) => setTaScore(Number(e.target.value))}
              className="w-full accent-blue-400"
            />
            <div className="text-[9px] text-gray-500 mt-1">Weight: {(taScore * 0.10).toFixed(1)} pts</div>
          </div>

        </div>
      </div>

      {/* Code Skeletons Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* Python Telegram Scraper */}
        <div className="bg-[#121212] border border-[#333] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-[#222] pb-2 mb-2">
            <div className="flex items-center space-x-2">
              <Send className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-xs font-bold text-white uppercase">
                telegram_scraper.py (Telethon Async Client)
              </span>
            </div>
            <button
              onClick={() => copyCode(telegramScraperCode, 'telegram')}
              className="px-2 py-1 bg-black hover:bg-[#1A1A1A] text-gray-300 border border-[#333] text-[10px] uppercase flex items-center space-x-1"
            >
              {copiedSection === 'telegram' ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
              <span>{copiedSection === 'telegram' ? 'COPIED' : 'COPY SCRIPT'}</span>
            </button>
          </div>
          <div className="bg-black p-3 border border-[#222] text-[10px] text-gray-300 overflow-x-auto max-h-[300px]">
            <pre>{telegramScraperCode}</pre>
          </div>
        </div>

        {/* Python DexScreener Scanner */}
        <div className="bg-[#121212] border border-[#333] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-[#222] pb-2 mb-2">
            <div className="flex items-center space-x-2">
              <Terminal className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="text-xs font-bold text-white uppercase">
                dexscreener_scanner.py (On-Chain Zero-Tolerance Filter)
              </span>
            </div>
            <button
              onClick={() => copyCode(dexscreenerScannerCode, 'dex')}
              className="px-2 py-1 bg-black hover:bg-[#1A1A1A] text-gray-300 border border-[#333] text-[10px] uppercase flex items-center space-x-1"
            >
              {copiedSection === 'dex' ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
              <span>{copiedSection === 'dex' ? 'COPIED' : 'COPY SCRIPT'}</span>
            </button>
          </div>
          <div className="bg-black p-3 border border-[#222] text-[10px] text-gray-300 overflow-x-auto max-h-[300px]">
            <pre>{dexscreenerScannerCode}</pre>
          </div>
        </div>

      </div>

    </div>
  );
};
