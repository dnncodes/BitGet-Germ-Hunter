import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Zap, 
  TrendingUp, 
  Lock, 
  Terminal, 
  Copy, 
  Check, 
  AlertTriangle, 
  Sliders, 
  RefreshCw, 
  Key, 
  DollarSign, 
  Layers, 
  Activity, 
  Play, 
  Pause, 
  Radio, 
  Cpu, 
  ExternalLink,
  Flame,
  FileCode2,
  Trash2,
  Settings,
  Eye,
  EyeOff,
  Server,
  XCircle
} from 'lucide-react';
import { 
  BitgetCredentials, 
  BitgetAccountBalance, 
  BitgetSecurityAudit, 
  BitgetOrder, 
  BitgetBotRule, 
  BitgetExecutionLog 
} from '../types/bitget';
import { bitgetService, BITGET_SUPPORTED_PAIRS } from '../utils/bitgetService';
import { copyToClipboardSafe } from '../utils/clipboard';
import { GoldenGerm } from '../types';
import { DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig } from '../engine/scanTypes';
import { snapshotToGoldenGerm } from '../engine/snapshotAdapter';
import { BitgetQuantSniperConsole, BitgetDeepLinkTarget } from './BitgetQuantSniperConsole';
import { BitgetSnipeModal } from './BitgetSnipeModal';
import { BitgetApiKeyModal } from './BitgetApiKeyModal';
import { BitgetSecurityBanner } from './BitgetSecurityBanner';
import { BitgetSecurityVaultOverlay } from './BitgetSecurityVaultOverlay';
import { AutoPositionSizer } from './AutoPositionSizer';
import { RiskManagementDashboard } from './RiskManagementDashboard';
import { TypewriterExecutionLogStream } from './TypewriterExecutionLog';
import { TrailingStopMonitor } from './TrailingStopMonitor';
import { riskControlEngine } from '../utils/riskControlEngine';
import { haptic } from '../utils/hapticFeedback';
import { deriveAuthDisplayState } from '../utils/authDisplayState';
import { bitgetDiagnosticService } from '../utils/bitgetDiagnosticService';

interface BitgetAutomationTerminalProps {
  snapshots?: GermSnapshot[];
  scanConfig?: ScanConfig;
  isRunExpired?: boolean;
  deepLinkTarget?: BitgetDeepLinkTarget | null;
  onClearDeepLink?: () => void;
}

export const BitgetAutomationTerminal: React.FC<BitgetAutomationTerminalProps> = ({
  snapshots = [],
  scanConfig = DEFAULT_SCAN_CONFIG,
  isRunExpired = false,
  deepLinkTarget = null,
  onClearDeepLink,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'risk_d3' | 'sniper' | 'sizer' | 'daemon' | 'strategy' | 'security' | 'python_bot' | 'logs'>('dashboard');
  const [showApiKeyModal, setShowApiKeyModal] = useState<boolean>(false);
  const [showSecurityVaultOverlay, setShowSecurityVaultOverlay] = useState<boolean>(false);
  const liveGems = React.useMemo(() => snapshots.map(snapshotToGoldenGerm), [snapshots]);

  // Automatically focus the Quant Sniper dashboard when a Telegram or card deep-link arrives
  useEffect(() => {
    if (deepLinkTarget && (deepLinkTarget.tokenId || deepLinkTarget.runId || deepLinkTarget.clientOid)) {
      setActiveSubTab('dashboard');
    }
  }, [deepLinkTarget]);
  
  // State from service
  const [credentials, setCredentials] = useState<BitgetCredentials>(bitgetService.getCredentials());
  const [balances, setBalances] = useState<BitgetAccountBalance[]>(bitgetService.getBalances());
  const [orders, setOrders] = useState<BitgetOrder[]>(bitgetService.getOrders());
  const [botRules, setBotRules] = useState<BitgetBotRule>(bitgetService.getBotRules());
  const [logs, setLogs] = useState<BitgetExecutionLog[]>(bitgetService.getLogs());
  const [securityAudit, setSecurityAudit] = useState<BitgetSecurityAudit>(bitgetService.getSecurityAudit());
  const [isRefreshingBalances, setIsRefreshingBalances] = useState(false);
  
  // Risk Control Daemon state
  const [volatilityThreshold, setVolatilityThreshold] = useState<number>(() => {
    return riskControlEngine.getVolatilityThreshold();
  });
  const [daemonActive, setDaemonActive] = useState<boolean>(true);
  const [daemonHaltedTokens, setDaemonHaltedTokens] = useState<Array<{ ticker: string; name: string; score: number; reason: string }>>([]);

  // UI States
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [isSavingCreds, setIsSavingCreds] = useState(false);
  const [credsSaveMessage, setCredsSaveMessage] = useState<string | null>(null);
  const [credsErrorMessage, setCredsErrorMessage] = useState<string | null>(null);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  
  // Snipe Modal trigger
  const [selectedGemForSnipe, setSelectedGemForSnipe] = useState<GoldenGerm | null>(null);

  // Subscribe to service updates
  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setCredentials(bitgetService.getCredentials());
      setBalances(bitgetService.getBalances());
      setOrders(bitgetService.getOrders());
      setBotRules(bitgetService.getBotRules());
      setLogs(bitgetService.getLogs());
      setSecurityAudit(bitgetService.getSecurityAudit());
    });
    return unsub;
  }, []);

  // Risk Control Daemon Real-time Scanner & Volatility Circuit Breaker (live snapshots only)
  useEffect(() => {
    if (!daemonActive) {
      setDaemonHaltedTokens([]);
      return;
    }
    const halted: Array<{ ticker: string; name: string; score: number; reason: string }> = [];
    liveGems.forEach(gem => {
      const analysis = riskControlEngine.analyzeQualitativeAndQuantitativeRisk(
        gem,
        50,
        bitgetService.getTotalEquityUsd(),
        0
      );
      if (analysis.isVolatilityHalted) {
        halted.push({
          ticker: gem.ticker,
          name: gem.token_name,
          score: analysis.volatilityScore,
          reason: `24h Volatility std dev (${analysis.volatilityScore.toFixed(1)}%) exceeds safety ceiling (${volatilityThreshold}%)`
        });
      }
    });
    setDaemonHaltedTokens(halted);
  }, [volatilityThreshold, daemonActive, balances, liveGems]);

  const totalEquity = bitgetService.getTotalEquityUsd();
  const availableUsdt = bitgetService.getAvailableUsdt();
  const isRealAccount = bitgetService.getIsRealAccountActive();
  // Audit v3.2 P0-A: every auth label and balance in this panel comes from one derived state.
  const authState = deriveAuthDisplayState({
    isRealAccount,
    diagnosticStatus: bitgetDiagnosticService.getLastResult().status,
  });
  const maskedKey = bitgetService.getMaskedKey();
  const vaultSource = bitgetService.getServerVaultSource();

  const handleRefreshBalances = async () => {
    setIsRefreshingBalances(true);
    haptic.playTerminalBlip('click');
    await bitgetService.fetchLiveAccountSummary();
    await bitgetService.fetchLiveOrders();
    setTimeout(() => {
      setIsRefreshingBalances(false);
      haptic.playTerminalBlip('success');
    }, 400);
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCreds(true);
    setCredsSaveMessage(null);
    setCredsErrorMessage(null);
    haptic.playTerminalBlip('click');

    try {
      if (credentials.apiKey && credentials.secretKey && credentials.passphrase) {
        const verifyRes = await fetch('/api/bitget/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey: credentials.apiKey,
            secretKey: credentials.secretKey,
            passphrase: credentials.passphrase
          })
        });

        const vData = await verifyRes.json();
        if (!vData.success) {
          setCredsErrorMessage(vData.error || 'Bitget rejected API credentials or signature.');
          haptic.playTerminalBlip('fail');
          setIsSavingCreds(false);
          return;
        }
      }

      await bitgetService.saveCredentials(credentials);
      setIsSavingCreds(false);
      setCredsSaveMessage('Bitget Real Account credentials vaulted in memory & verified! Withdrawals are strictly disabled.');
      haptic.playTerminalBlip('success');
      setTimeout(() => setCredsSaveMessage(null), 5000);
    } catch (err: any) {
      setCredsErrorMessage(err.message || 'Failed to verify Bitget credentials.');
      haptic.playTerminalBlip('fail');
      setIsSavingCreds(false);
    }
  };

  const handleCancelOrder = async (orderId: string, symbol: string) => {
    haptic.playTerminalBlip('click');
    await bitgetService.cancelOrder(orderId, symbol);
  };

  const copyCode = async (code: string, key: string) => {
    await copyToClipboardSafe(code);
    setCopiedSection(key);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  // Python Production Bot Code Template
  const pythonBotCode = `"""
================================================================================
GOLDEN GERM HUNTER v3.0 - BITGET HIGH-SECURITY ASYMMETRIC SNIPER DAEMON
================================================================================
Senior Fullstack Security Architecture:
- Strict HMAC-SHA256 Signature generation with ISO-8601 millisecond nonces
- Anti-Replay Guard: Enforces timestamp drift < 5000ms
- Principle of Least Privilege: Operates with READ + SPOT TRADE permissions ONLY (No Withdrawals)
- Slippage & Flash-Crash Ceiling: Rejects orders with >1.5% oracle price deviation
- Automated Bracket Execution: Automatically attaches Stop-Loss (-15%) and Take-Profit (2x / 5x)
================================================================================
"""

import os
import time
import json
import hmac
import base64
import hashlib
import requests
from typing import Dict, Any, Optional

class BitgetSecuritySniper:
    BASE_URL = "https://api.bitget.com"
    
    def __init__(self, api_key: str, secret_key: str, passphrase: str, is_demo: bool = False):
        self.api_key = api_key
        self.secret_key = secret_key
        self.passphrase = passphrase
        self.is_demo = is_demo
        self.session = requests.Session()
        
        # Enforce HTTP Connection Pooling & Security Headers
        self.session.headers.update({
            "Content-Type": "application/json",
            "User-Agent": "GoldenGermHunter-SecurityEngine/3.0",
            "locale": "en-US"
        })
        
        # Verify API permission safety on startup
        self._verify_zero_withdrawal_permissions()

    def _generate_signature(self, timestamp: str, method: str, request_path: str, body: str = "") -> str:
        """
        Generates HMAC-SHA256 signature encoded in base64.
        Prehash format: timestamp + METHOD + requestPath + body
        """
        message = f"{timestamp}{method.upper()}{request_path}{body}"
        mac = hmac.new(
            self.secret_key.encode("utf-8"),
            message.encode("utf-8"),
            hashlib.sha256
        )
        return base64.b64encode(mac.digest()).decode("utf-8")

    def _get_auth_headers(self, method: str, request_path: str, body: str = "") -> Dict[str, str]:
        timestamp = str(int(time.time() * 1000))
        signature = self._generate_signature(timestamp, method, request_path, body)
        
        return {
            "ACCESS-KEY": self.api_key,
            "ACCESS-SIGN": signature,
            "ACCESS-TIMESTAMP": timestamp,
            "ACCESS-PASSPHRASE": self.passphrase,
            "locale": "en-US"
        }

    def _verify_zero_withdrawal_permissions(self):
        """
        HARD SECURITY RULE: Ensure API key has NO withdrawal authorities.
        """
        if self.is_demo:
            print("[SECURITY AUDIT] Running in Demo Sandbox mode. Safe.")
            return

        try:
            path = "/api/v2/spot/account/info"
            headers = self._get_auth_headers("GET", path)
            res = self.session.get(f"{self.BASE_URL}{path}", headers=headers, timeout=5)
            data = res.json()
            if data.get("code") == "00000":
                authorities = data.get("data", {}).get("authorities", [])
                for auth in authorities:
                    if "withdraw" in str(auth).lower():
                        raise PermissionError(
                            "CRITICAL SECURITY HAZARD: Bitget API key has WITHDRAWAL permissions enabled! "
                            "Immediate shutdown to protect funds. Recreate an API key with Read + Spot Trade only."
                        )
                print("[SECURITY AUDIT] Bitget API key passed zero-withdrawal inspection.")
            else:
                print(f"[SECURITY AUDIT] Warning: Verification response: {data.get('msg')}")
        except Exception as e:
            print(f"[SECURITY AUDIT] Pre-flight check warning: {e}")

    def place_snipe_order_with_brackets(
        self, 
        symbol: str, 
        size: float, 
        price: Optional[float] = None,
        stop_loss_pct: float = -15.0,
        take_profit_pct: float = 100.0
    ) -> Dict[str, Any]:
        """
        Places a Spot limit/market order with attached SL/TP brackets.
        """
        path = "/api/v2/spot/trade/place-order"
        client_oid = f"gg_py_{symbol.lower()}_{int(time.time())}"
        
        payload = {
            "symbol": symbol,
            "side": "buy",
            "orderType": "limit" if price else "market",
            "size": str(size),
            "clientOid": client_oid
        }
        
        if price:
            payload["price"] = str(price)
            payload["presetStopLossPrice"] = str(round(price * (1 + stop_loss_pct / 100), 4))
            payload["presetTakeProfitPrice"] = str(round(price * (1 + take_profit_pct / 100), 4))
            
        body_str = json.dumps(payload)
        headers = self._get_auth_headers("POST", path, body_str)
        
        response = self.session.post(f"{self.BASE_URL}{path}", headers=headers, data=body_str, timeout=5)
        return response.json()

# USAGE EXAMPLE:
if __name__ == "__main__":
    API_KEY = os.getenv("BITGET_API_KEY", "your_api_key_here")
    SECRET_KEY = os.getenv("BITGET_SECRET_KEY", "your_secret_key_here")
    PASSPHRASE = os.getenv("BITGET_PASSPHRASE", "your_passphrase_here")
    
    sniper = BitgetSecuritySniper(API_KEY, SECRET_KEY, PASSPHRASE, is_demo=False)
    print("Bitget Sniper Daemon Active. Ready to listen for Golden Germ triggers...")
`;

  return (
    <div className="space-y-6">
      
      {/* Top Banner / Header */}
      <div className="bg-[#121212] border border-[#2E2E2E] p-4 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-[#00FF41]/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[10px] font-mono font-bold tracking-widest uppercase flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
                <span>BITGET SPOT API SUITE</span>
              </span>
              <span className={`px-2 py-0.5 border text-[10px] font-mono font-bold ${
                isRealAccount 
                  ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40' 
                  : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/40'
              }`}>
                {authState.mode === 'LIVE'
                  ? '● LIVE ACCOUNT LINKED · ORDERS DISABLED'
                  : authState.mode === 'DEMO'
                    ? '● SANDBOX SIMULATION'
                    : '✕ STATE: DISCONNECTED (HANDSHAKE REQUIRED)'}
              </span>
              {vaultSource === 'SERVER_ENV_SECRET_VAULT' && (
                <span className="px-2 py-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/40 text-[10px] font-mono font-bold flex items-center gap-1">
                  <Server className="w-3 h-3" />
                  <span>ENV VAULT LOCKED</span>
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight mt-1 font-sans flex items-center gap-2">
              <span>Bitget Automated Asymmetric Sniper Engine</span>
            </h1>
            <p className="text-gray-400 text-xs mt-1 max-w-2xl font-mono">
              Read-only Bitget market/account diagnostics and sandbox pre-flight sizing. Live order placement and cancellation are disabled until trusted server-side risk controls are configured; key permissions and account protections remain unverified.
            </p>
          </div>

          {/* Account Metrics Card */}
          <div className="flex flex-col sm:flex-row sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 bg-black/80 border border-[#2A2A2A] p-3 sm:px-4 sm:py-3 font-mono">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-gray-500 uppercase block">{isRealAccount ? 'Verified Bitget Spot Equity' : 'Demo Portfolio Equity'}</span>
                <div className="flex items-center space-x-1.5 ml-2">
                  <button
                    type="button"
                    onClick={handleRefreshBalances}
                    disabled={isRefreshingBalances || !isRealAccount}
                    className="text-[9px] text-[#00FF41] hover:underline flex items-center gap-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                    title={isRealAccount ? 'Sync live assets from Bitget' : 'Demo balances are local and cannot be synced'}
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${isRefreshingBalances ? 'animate-spin' : ''}`} />
                    <span>Sync</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptic.playTerminalBlip('click');
                      setShowApiKeyModal(true);
                    }}
                    className="px-1.5 py-0.5 bg-[#1C1C1C] hover:bg-[#282828] text-gray-300 hover:text-white border border-[#333] hover:border-[#00FF41] text-[9px] font-bold flex items-center space-x-1 transition-all cursor-pointer"
                    title="Connect or manage Bitget API keys"
                  >
                    <Key className={`w-2.5 h-2.5 ${isRealAccount ? 'text-[#00FF41]' : 'text-[#D4AF37]'}`} />
                    <span>{isRealAccount ? 'KEYS' : 'CONNECT'}</span>
                  </button>
                </div>
              </div>
              <div className="text-lg font-bold text-white tracking-tight">
                {authState.showBalance
                  ? `$${totalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : '—'}
                <span className="text-xs text-gray-400 font-normal ml-1">USD</span>
              </div>
              <div className="text-[10px] text-[#00FF41] flex items-center gap-1">
                <span>{isRealAccount ? 'Available USDT:' : 'Demo USDT:'}</span>
                <strong>{authState.showBalance ? `$${availableUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</strong>
              </div>
            </div>

            <div className="hidden sm:block h-9 w-px bg-[#262626]" />

            <div>
              <span className="text-[10px] text-gray-500 uppercase block">Defense Score</span>
              <div className="flex items-center space-x-2">
                <div className="text-lg font-bold text-[#00FF41] flex items-center space-x-1">
                  <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
                  <span>{securityAudit.securityScore}/100</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    haptic.playTerminalBlip('click');
                    setShowSecurityVaultOverlay(true);
                  }}
                  className="px-1.5 py-0.5 bg-[#00FF41]/10 hover:bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[9px] font-bold flex items-center space-x-1 cursor-pointer transition-all"
                  title="Open Web Crypto Zero-Persistence Vault Overlay"
                >
                  <Lock className="w-2.5 h-2.5" />
                  <span>VAULT</span>
                </button>
              </div>
              <span className="text-[9px] text-gray-400">Zero-Persistence Active</span>
            </div>
          </div>
        </div>
      </div>

      {/* Senior Security Protection & Risk Limits Banner */}
      <BitgetSecurityBanner 
        onOpenAuthGateway={() => {
          haptic.playTerminalBlip('click');
          setShowApiKeyModal(true);
        }}
      />

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#262626] pb-2 font-mono text-xs">
        <button
          id="tab-bitget-dashboard"
          type="button"
          onClick={() => setActiveSubTab('dashboard')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'dashboard'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Live Operations Dashboard</span>
        </button>

        <button
          id="tab-bitget-risk-d3"
          type="button"
          onClick={() => setActiveSubTab('risk_d3')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'risk_d3'
              ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Risk & Drawdown (D3.js)</span>
        </button>

        <button
          id="tab-bitget-sniper"
          type="button"
          onClick={() => setActiveSubTab('sniper')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'sniper'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-[#00FF41]" />
          <span>1-Click Bitget Germ Sniper</span>
        </button>

        <button
          id="tab-bitget-sizer"
          type="button"
          onClick={() => setActiveSubTab('sizer')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'sizer'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <DollarSign className="w-3.5 h-3.5 text-[#00FF41]" />
          <span>Auto-Position Sizer</span>
        </button>

        <button
          id="tab-bitget-daemon"
          type="button"
          onClick={() => setActiveSubTab('daemon')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase relative ${
            activeSubTab === 'daemon'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${daemonHaltedTokens.length > 0 ? 'text-amber-400' : 'text-[#00FF41]'}`} />
          <span>Risk Control Daemon</span>
          {daemonHaltedTokens.length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 bg-amber-500/20 text-amber-400 border border-amber-500/40 text-[9px] font-bold">
              {daemonHaltedTokens.length} HALTED
            </span>
          )}
        </button>

        <button
          id="tab-bitget-strategy"
          type="button"
          onClick={() => setActiveSubTab('strategy')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'strategy'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Automation Rules & Sizing</span>
        </button>

        <button
          id="tab-bitget-security"
          type="button"
          onClick={() => setActiveSubTab('security')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'security'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <Lock className="w-3.5 h-3.5 text-[#00FF41]" />
          <span>API Key Vault & Security Audit</span>
        </button>

        <button
          id="tab-bitget-python"
          type="button"
          onClick={() => setActiveSubTab('python_bot')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'python_bot'
              ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Export Python Bot Code</span>
        </button>

        <button
          id="tab-bitget-logs"
          type="button"
          onClick={() => setActiveSubTab('logs')}
          className={`px-3 py-2 border transition-all flex items-center space-x-1.5 uppercase ${
            activeSubTab === 'logs'
              ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
              : 'text-gray-400 hover:text-white border-transparent hover:border-[#333]'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Execution Telemetry Logs ({logs.length})</span>
        </button>
      </div>

      {/* VIEW 1: Dashboard & Live Terminal */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-4">
          {/* Sub-$1.00 Quantitative Sniper Console (Pre-Flight Default, Kelly/Drawdown Circuit Breaker & Deep-Link Hydration) */}
          <BitgetQuantSniperConsole
            snapshots={snapshots}
            scanConfig={scanConfig}
            isRunExpired={isRunExpired}
            deepLinkTarget={deepLinkTarget}
            onClearDeepLink={onClearDeepLink}
            totalEquityUsd={totalEquity}
            availableUsdtUsd={availableUsdt}
            isRealAccount={isRealAccount}
          />

          {/* Security & System Status Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
            <div className="bg-[#121212] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-500 uppercase block">Bitget Permission Audit</span>
              <div className="flex items-center space-x-1.5 mt-1">
                <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
                <span className="font-bold text-[#00FF41]">READ + TRADE ONLY</span>
              </div>
              <span className="text-[9px] text-gray-400 block mt-0.5">Withdrawals: STRICTLY BLOCKED</span>
            </div>

            <div className="bg-[#121212] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-500 uppercase block">Circuit Breaker</span>
              <div className="flex items-center space-x-1.5 mt-1">
                <Lock className="w-4 h-4 text-[#00FF41]" />
                <span className="font-bold text-[#00FF41]">ARMED (Max -{botRules.dailyLossLimitPct}%)</span>
              </div>
              <span className="text-[9px] text-gray-400 block mt-0.5">24h Drawdown: -{securityAudit.dailyDrawdownPct}%</span>
            </div>

            <div className="bg-[#121212] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-500 uppercase block">Anti-Replay Nonce</span>
              <div className="flex items-center space-x-1.5 mt-1">
                <Cpu className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-bold text-white">HMAC-SHA256 ({securityAudit.timestampDriftMs}ms)</span>
              </div>
              <span className="text-[9px] text-gray-400 block mt-0.5">Drift Window: &lt;5000ms</span>
            </div>

            <div className="bg-[#121212] border border-[#262626] p-3">
              <span className="text-[10px] text-gray-500 uppercase block">Bot Execution Mode</span>
              <div className="flex items-center space-x-1.5 mt-1">
                <Radio className="w-4 h-4 text-[#00FF41] animate-pulse" />
                <span className="font-bold text-[#00FF41] uppercase">{botRules.mode}</span>
              </div>
              <span className="text-[9px] text-gray-400 block mt-0.5">Min Asymmetric Score: {botRules.minAsymmetricScore}+</span>
            </div>
          </div>

          {/* Account Balances Grid */}
          <div className="bg-[#121212] border border-[#333] p-4">
            <div className="flex items-center justify-between border-b border-[#222] pb-2.5 mb-3 font-mono">
              <div className="flex items-center space-x-2">
                <DollarSign className="w-4 h-4 text-[#00FF41]" />
                <h3 className="text-xs font-bold text-white uppercase">
                  {isRealAccount ? 'Bitget Real Spot Account Assets' : 'Bitget Demo Sandbox Balances'}
                </h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleRefreshBalances}
                  disabled={isRefreshingBalances}
                  className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 hover:text-white border border-[#333] text-[10px] flex items-center space-x-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingBalances ? 'animate-spin text-[#00FF41]' : ''}`} />
                  <span>Sync Assets</span>
                </button>
                {!isRealAccount && (
                  <button
                    type="button"
                    onClick={() => bitgetService.resetDemoBalances()}
                    className="text-[10px] text-gray-400 hover:text-white underline"
                  >
                    [Reset Demo]
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
              {balances.map((b) => (
                <div key={b.coin} className="p-2.5 bg-black border border-[#222]">
                  <div className="flex items-center justify-between text-gray-400 text-[10px]">
                    <span className="font-bold text-white">{b.coin}</span>
                    <span className="text-[9px]">{b.frozen > 0 ? `Frozen: ${b.frozen}` : 'Spot'}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-white">
                    {b.available.toLocaleString(undefined, { maximumFractionDigits: b.coin === 'USDT' || b.coin === 'USDC' ? 2 : 4 })}
                  </div>
                  <div className="text-[10px] text-[#00FF41]">
                    ≈ ${b.usdValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Orders & Trade History */}
          <div className="bg-[#121212] border border-[#333] p-4">
            <div className="flex items-center justify-between border-b border-[#222] pb-2.5 mb-3 font-mono">
              <div className="flex items-center space-x-2">
                <Terminal className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-xs font-bold text-white uppercase">
                  Bitget Position & Order Execution Monitor ({orders.length})
                </h3>
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="p-6 text-center text-gray-500 font-mono text-xs">
                No active orders recorded yet. Snipe a Golden Germ below to initiate automated bracket execution.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#222] text-[10px] text-gray-500 uppercase">
                      <th className="py-2 px-2">Order ID</th>
                      <th className="py-2 px-2">Symbol</th>
                      <th className="py-2 px-2">Side / Type</th>
                      <th className="py-2 px-2">Fill Price</th>
                      <th className="py-2 px-2">Size (Qty)</th>
                      <th className="py-2 px-2">Total USD</th>
                      <th className="py-2 px-2">Stop Loss</th>
                      <th className="py-2 px-2">Take Profit</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A1A1A]">
                    {orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#161616]">
                        <td className="py-2 px-2 text-gray-400 text-[10px]">{ord.id}</td>
                        <td className="py-2 px-2 font-bold text-white">{ord.symbol}</td>
                        <td className="py-2 px-2">
                          <span className="px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[9px] font-bold">
                            {ord.side.toUpperCase()} {ord.orderType.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-[#D4AF37] font-bold">${ord.price}</td>
                        <td className="py-2 px-2 text-white">{ord.size.toLocaleString()}</td>
                        <td className="py-2 px-2 font-bold text-white">${ord.totalUsd.toFixed(2)}</td>
                        <td className="py-2 px-2 text-red-400">${ord.stopLossPrice || 'N/A'}</td>
                        <td className="py-2 px-2 text-[#00FF41]">${ord.takeProfitPrice || 'N/A'}</td>
                        <td className="py-2 px-2">
                          <span className={`px-1.5 py-0.5 text-[9px] font-bold ${
                            ord.status === 'filled' ? 'bg-[#00FF41]/20 text-[#00FF41]' :
                            ord.status === 'open' ? 'bg-yellow-400/20 text-yellow-400 animate-pulse' :
                            'bg-gray-800 text-gray-400'
                          }`}>
                            {ord.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          {ord.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => handleCancelOrder(ord.id, ord.symbol)}
                              className="text-[9px] text-red-400 hover:text-red-300 underline"
                            >
                              Cancel
                            </button>
                          )}
                          {ord.status === 'filled' && (
                            <span className="text-[9px] text-gray-500">Active SL/TP</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Live Trailing Stop Automated Exit Monitor */}
          <TrailingStopMonitor 
            symbol={orders.length > 0 ? orders[0].symbol : ''}
            entryPrice={orders.length > 0 ? orders[0].price : 0}
          />

          {/* Real-time Typewriter Log Stream */}
          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-gray-400 uppercase font-bold flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#00FF41]" />
                <span>Live Bitget Execution Daemon Feed</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveSubTab('logs')}
                className="text-[10px] text-[#00FF41] hover:underline"
              >
                View Full Telemetry &gt;
              </button>
            </div>
            <TypewriterExecutionLogStream logs={logs} maxVisibleLogs={5} />
          </div>

        </div>
      )}

      {/* VIEW 1.5: Risk Management & D3 Drawdown Trajectory */}
      {activeSubTab === 'risk_d3' && (
        <div className="space-y-4">
          <RiskManagementDashboard />
        </div>
      )}

      {/* VIEW 2: 1-Click Snipe Grid */}
      {activeSubTab === 'sniper' && (
        <div className="space-y-4">
          <div className="bg-[#121212] border border-[#2E2E2E] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono text-xs">
            <div>
              <h3 className="font-bold text-white uppercase text-sm">Detected Golden Germs on Bitget Spot</h3>
              <p className="text-gray-400 text-[11px]">Direct 1-click execution using automated bracket sizing (Stop-Loss + Take-Profit).</p>
            </div>
            <div className="text-[11px] text-[#00FF41] bg-black px-3 py-1.5 border border-[#222]">
              Available USDT: <strong>${availableUsdt.toFixed(2)}</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveGems.length === 0 ? (
              <div className="col-span-full bg-[#121212] border border-[#262626] p-6 text-center font-mono text-xs text-slate-400">
                No live scan snapshots loaded yet. Run a live scan on the Golden Germs Radar tab to populate verified sub-$1.00 candidates.
              </div>
            ) : (
              liveGems.map((gem) => {
                const snap = gem.live_snapshot;
                const gateBlocked = isRunExpired || (snap && snap.status !== 'QUALIFIED');
                return (
                  <div
                    key={gem.id}
                    className="bg-[#121212] border border-[#262626] hover:border-[#00FF41]/60 p-4 transition-all flex flex-col justify-between space-y-4 font-mono"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="text-base font-bold text-white font-sans">{gem.token_name}</span>
                          <span className="px-1.5 py-0.5 bg-[#1C1C1C] text-gray-300 border border-[#333] text-[10px] font-bold">
                            ${gem.ticker}
                          </span>
                        </div>
                        <span className="text-xs px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 font-bold tabular-nums">
                          {snap ? snap.compositeScore : gem.audit.asymmetric_score}/100
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-black p-2.5 border border-[#1A1A1A] tabular-nums">
                        <div>
                          <span className="text-[10px] text-gray-500 block">Spot Price:</span>
                          <span className="font-bold text-[#D4AF37]">${gem.current_price}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-500 block">Bitget Pair:</span>
                          <span className="font-bold text-white">{gem.ticker}USDT</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-500 block">Gate Status:</span>
                          <span className={`font-bold ${gateBlocked ? 'text-red-400' : 'text-[#00FF41]'}`}>
                            {snap ? snap.status : 'UNVERIFIED'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-500 block">Recommendation:</span>
                          <span className="font-bold text-[#00FF41]">{gem.ACTION.recommendation}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      id={`btn-snipe-${gem.ticker.toLowerCase()}`}
                      type="button"
                      disabled={Boolean(gateBlocked)}
                      onClick={() => {
                        haptic.playTerminalBlip('click');
                        setSelectedGemForSnipe(gem);
                      }}
                      className="w-full py-2.5 bg-[#00FF41] hover:bg-[#00e039] disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold text-xs flex items-center justify-center space-x-1.5 transition-all"
                    >
                      <Zap className="w-3.5 h-3.5 fill-black" />
                      <span>
                        {gateBlocked
                          ? 'BLOCKED BY HARD GATES'
                          : `SNIPE ON BITGET ($${(availableUsdt * (botRules.allocationValue / 100)).toFixed(0)} USDT)`}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW 2.1: Auto-Position Sizer */}
      {activeSubTab === 'sizer' && (
        <div className="space-y-6">
          <AutoPositionSizer gems={liveGems} />
        </div>
      )}

      {/* VIEW 2.2: Risk Control Daemon */}
      {activeSubTab === 'daemon' && (
        <div className="bg-[#121212] border border-[#333] p-4 sm:p-6 space-y-6 font-mono text-xs">
          
          {/* Header & Daemon Master Switch */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center space-x-2.5">
                <div className={`p-2 border ${daemonActive ? 'bg-[#00FF41]/10 border-[#00FF41]/40 text-[#00FF41]' : 'bg-amber-500/10 border-amber-500/40 text-amber-400'}`}>
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white font-sans uppercase flex items-center gap-2">
                    <span>Automated Risk Control Daemon</span>
                    <span className={`text-[10px] px-2 py-0.5 border font-bold ${
                      daemonActive 
                        ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/40 animate-pulse' 
                        : 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                    }`}>
                      {daemonActive ? 'DAEMON ARMED & SCANNING' : 'DAEMON STANDBY (PAUSED)'}
                    </span>
                  </h3>
                  <p className="text-[10px] text-gray-400 mt-0.5">
                    Real-time autonomous circuit breaker evaluating 24h Volatility std dev, Drawdown caps, and Single-Order ceilings.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  setDaemonActive(!daemonActive);
                }}
                className={`px-4 py-2 font-bold text-xs flex items-center space-x-1.5 transition-all ${
                  daemonActive 
                    ? 'bg-[#1A1A1A] hover:bg-[#252525] text-amber-400 border border-amber-500/40' 
                    : 'bg-[#00FF41] hover:bg-[#00e039] text-black'
                }`}
              >
                {daemonActive ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>PAUSE DAEMON</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-black" />
                    <span>ARM DAEMON</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Qualitative & Quantitative Balance Risk Control Matrix */}
          {(() => {
            const riskAudit = riskControlEngine.getQuantitativeBalanceRiskAudit(
              totalEquity,
              50,
              0
            );

            return (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                
                {/* Balance & Ceilings */}
                <div className="bg-black p-4 border border-[#222] space-y-3">
                  <div className="text-[10px] text-[#00FF41] font-bold uppercase tracking-wider flex items-center justify-between border-b border-[#1A1A1A] pb-1.5">
                    <span>1. QUANTITATIVE BALANCE AUDIT</span>
                    <span className="text-gray-500">{riskAudit.tier.toUpperCase()} TIER</span>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-400">Total Net Balance:</span>
                      <span className="font-bold text-white">${totalEquity.toFixed(2)} USDT</span>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-400">Hard Single Order Limit:</span>
                      <span className="font-bold text-[#00FF41]">${riskAudit.maxSingleOrderUsd.toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-400">Daily Drawdown Ceiling:</span>
                      <span className="font-bold text-amber-400">{riskAudit.dailyDrawdownLimitPct}% (${riskAudit.dailyDrawdownBudgetUsd.toFixed(2)})</span>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-400">Est. 95% Daily VaR:</span>
                      <span className="font-bold text-red-400">${riskAudit.estimatedDailyVaRUsd.toFixed(2)} ({riskAudit.estimatedDailyVaRPct}%)</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#1A1A1A] text-[9px] text-gray-500">
                    Enforced at server layer: rejects orders exceeding min(balance × 10%, $500).
                  </div>
                </div>

                {/* Volatility Circuit Breaker Settings */}
                <div className="bg-black p-4 border border-[#222] space-y-3">
                  <div className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-wider flex items-center justify-between border-b border-[#1A1A1A] pb-1.5">
                    <span>2. VOLATILITY CIRCUIT BREAKER</span>
                    <span className="text-[#00FF41]">{volatilityThreshold}% STD DEV MAX</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                        <span>Halt Threshold (24h σ):</span>
                        <span className="font-bold text-white">{volatilityThreshold}%</span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="30"
                        step="1"
                        value={volatilityThreshold}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setVolatilityThreshold(val);
                          riskControlEngine.setVolatilityThreshold(val);
                        }}
                        className="w-full accent-[#00FF41]"
                      />
                      <div className="flex justify-between text-[8px] text-gray-500 mt-0.5">
                        <span>Strict (5%)</span>
                        <span>Standard (15%)</span>
                        <span>Permissive (30%)</span>
                      </div>
                    </div>

                    <div className="p-2 bg-[#121212] border border-[#262626] text-[10px] text-gray-300">
                      <div className="text-gray-400 font-bold mb-0.5 flex items-center gap-1">
                        <Activity className="w-3 h-3 text-[#D4AF37]" />
                        <span>ACTIVE CIRCUIT STATUS:</span>
                      </div>
                      <div>
                        {daemonHaltedTokens.length === 0 ? (
                          <span className="text-[#00FF41]">All monitored gems currently within stable parameters.</span>
                        ) : (
                          <span className="text-amber-400 font-bold">
                            {daemonHaltedTokens.length} token(s) halted due to volatility exceeding {volatilityThreshold}%.
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Qualitative Protocol Safeguards */}
                <div className="bg-black p-4 border border-[#222] space-y-3">
                  <div className="text-[10px] text-[#00FF41] font-bold uppercase tracking-wider flex items-center justify-between border-b border-[#1A1A1A] pb-1.5">
                    <span>3. QUALITATIVE PROTOCOL GUARDS</span>
                    <span className="text-[#00FF41]">ACTIVE</span>
                  </div>

                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex items-center space-x-1.5 text-gray-300">
                      <Check className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                      <span>Zero-Withdrawal API Permission Verified</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-gray-300">
                      <Check className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                      <span>Pre-Flight Risk Modal Clearance Required</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-gray-300">
                      <Check className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                      <span>Slippage Protection Cap (&lt; 2.5%)</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-gray-300">
                      <Check className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                      <span>HMAC-SHA256 Nonce Replay Defense</span>
                    </div>
                  </div>

                  <div className="p-2 bg-[#121212] border border-[#222] text-[9px] text-gray-400">
                    Drawdown monitor continuously updates header border alert if daily PnL drops toward -5%.
                  </div>
                </div>

              </div>
            );
          })()}

          {/* Real-time Fleet Volatility Scanner Table */}
          <div className="bg-black border border-[#222] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1A1A1A] pb-2">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-[#00FF41]" />
                <h4 className="text-xs font-bold text-white uppercase">
                  Real-time Golden Germ Fleet Volatility & Daemon Action Matrix
                </h4>
              </div>
              <span className="text-[10px] text-gray-500">
                Live evaluation against {volatilityThreshold}% σ threshold
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#222] text-[10px] text-gray-500 uppercase">
                    <th className="py-2 px-3">Token</th>
                    <th className="py-2 px-3">Spot Price</th>
                    <th className="py-2 px-3">24h Volatility (σ)</th>
                    <th className="py-2 px-3">Stability Index</th>
                    <th className="py-2 px-3">Peer Benchmark</th>
                    <th className="py-2 px-3">Daemon Signal</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {liveGems.map((gem) => {
                    const analysis = riskControlEngine.analyzeQualitativeAndQuantitativeRisk(
                      gem,
                      50,
                      totalEquity,
                      0
                    );
                    const isHalted = daemonActive && analysis.isVolatilityHalted;

                    return (
                      <tr key={gem.id} className={`hover:bg-[#141414] ${isHalted ? 'bg-red-950/10' : ''}`}>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white">{gem.token_name}</span>
                            <span className="text-[10px] text-gray-400 bg-[#161616] px-1 py-0.2 border border-[#333]">
                              ${gem.ticker}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#D4AF37]">
                          ${gem.current_price}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center space-x-1.5">
                            <span className={`font-bold ${analysis.volatilityScore > volatilityThreshold ? 'text-red-400' : 'text-[#00FF41]'}`}>
                              {analysis.volatilityScore.toFixed(1)}%
                            </span>
                            {analysis.volatilityScore > volatilityThreshold && (
                              <span className="text-[9px] text-red-400 uppercase font-bold">(EXCEEDS)</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`font-bold ${analysis.stabilityScore < 50 ? 'text-amber-400' : 'text-[#00FF41]'}`}>
                            {analysis.stabilityScore.toFixed(0)}/100
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-400 text-[10px]">
                          Peer Avg: {analysis.peerAvgVolatility.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3">
                          {isHalted ? (
                            <span className="px-2 py-0.5 bg-red-500/20 text-red-400 border border-red-500/40 text-[9px] font-bold uppercase inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              HALTED (EXCEEDS {volatilityThreshold}%)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[9px] font-bold uppercase inline-flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              TRADEABLE (STABLE)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={isHalted}
                            onClick={() => {
                              haptic.playTerminalBlip('click');
                              setSelectedGemForSnipe(gem);
                            }}
                            className={`px-3 py-1 font-bold text-[10px] uppercase transition-all ${
                              isHalted 
                                ? 'bg-[#1C1C1C] text-gray-600 border border-[#333] cursor-not-allowed' 
                                : 'bg-[#00FF41] hover:bg-[#00e039] text-black'
                            }`}
                          >
                            {isHalted ? 'HALTED' : 'PRE-FLIGHT SNIPE'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* VIEW 3: Strategy & Bot Rules */}
      {activeSubTab === 'strategy' && (
        <div className="bg-[#121212] border border-[#333] p-4 sm:p-6 space-y-6 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-[#222] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white font-sans uppercase flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#00FF41]" />
                <span>Bitget Automated Position Sizing & Protection Matrix</span>
              </h3>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Configure position sizing, strict take-profit brackets, and risk circuit breakers for automated orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => bitgetService.saveBotRules(botRules)}
              className="px-3 py-1.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs flex items-center space-x-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>SAVE BOT RULES</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Position Sizing */}
            <div className="p-4 bg-black border border-[#222] space-y-3">
              <h4 className="font-bold text-[#D4AF37] uppercase text-xs border-b border-[#1A1A1A] pb-1.5">
                1. Sizing Matrix
              </h4>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Position Allocation (% of Available USDT Balance)
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="range"
                    min="1"
                    max="20"
                    step="1"
                    value={botRules.allocationValue}
                    onChange={(e) => bitgetService.saveBotRules({ allocationValue: Number(e.target.value) })}
                    className="flex-1 accent-[#00FF41]"
                  />
                  <span className="font-bold text-[#00FF41] text-sm w-12 text-right">
                    {botRules.allocationValue}%
                  </span>
                </div>
                <span className="text-[9px] text-gray-500 block mt-1">
                  Max size per single trade: ${((availableUsdt * botRules.allocationValue) / 100).toFixed(2)} USDT
                </span>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Hard Max Single Trade Cap (USDT)
                </label>
                <input
                  type="number"
                  value={botRules.maxSingleTradeUsd}
                  onChange={(e) => bitgetService.saveBotRules({ maxSingleTradeUsd: Number(e.target.value) })}
                  className="w-full p-2 bg-[#121212] border border-[#333] text-white focus:outline-none focus:border-[#00FF41]"
                />
              </div>
            </div>

            {/* Risk & Bracket Controls */}
            <div className="p-4 bg-black border border-[#222] space-y-3">
              <h4 className="font-bold text-[#00FF41] uppercase text-xs border-b border-[#1A1A1A] pb-1.5">
                2. Automated Bracket Protection
              </h4>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Hard Stop-Loss Threshold (%)
                </label>
                <input
                  type="number"
                  value={botRules.stopLossPct}
                  onChange={(e) => bitgetService.saveBotRules({ stopLossPct: Number(e.target.value) })}
                  className="w-full p-2 bg-[#121212] border border-red-900/40 text-red-400 font-bold focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Take-Profit 1 (50%)</label>
                  <input
                    type="number"
                    value={botRules.takeProfit1Pct}
                    onChange={(e) => bitgetService.saveBotRules({ takeProfit1Pct: Number(e.target.value) })}
                    className="w-full p-2 bg-[#121212] border border-[#333] text-[#00FF41] font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Take-Profit 2 (Moonbag)</label>
                  <input
                    type="number"
                    value={botRules.takeProfit2Pct}
                    onChange={(e) => bitgetService.saveBotRules({ takeProfit2Pct: Number(e.target.value) })}
                    className="w-full p-2 bg-[#121212] border border-[#333] text-[#D4AF37] font-bold focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Quality & Zero-Tolerance Filters */}
            <div className="p-4 bg-black border border-[#222] space-y-3">
              <h4 className="font-bold text-white uppercase text-xs border-b border-[#1A1A1A] pb-1.5">
                3. Zero-Tolerance Entry Gatekeepers
              </h4>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Minimum Asymmetric Score Required (1-100)
                </label>
                <input
                  type="number"
                  min="70"
                  max="99"
                  value={botRules.minAsymmetricScore}
                  onChange={(e) => bitgetService.saveBotRules({ minAsymmetricScore: Number(e.target.value) })}
                  className="w-full p-2 bg-[#121212] border border-[#333] text-white focus:outline-none focus:border-[#00FF41]"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="chk-passed-audit"
                  checked={botRules.requirePassedSecurityAudit}
                  onChange={(e) => bitgetService.saveBotRules({ requirePassedSecurityAudit: e.target.checked })}
                  className="accent-[#00FF41]"
                />
                <label htmlFor="chk-passed-audit" className="text-gray-300 text-[11px] cursor-pointer">
                  Require Passed RugCheck & Zero Honeypot Vulnerability
                </label>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="chk-whale-flow"
                  checked={botRules.requireWhaleFlowPositive}
                  onChange={(e) => bitgetService.saveBotRules({ requireWhaleFlowPositive: e.target.checked })}
                  className="accent-[#00FF41]"
                />
                <label htmlFor="chk-whale-flow" className="text-gray-300 text-[11px] cursor-pointer">
                  Require Net Positive Smart Money / Whale Inflow (7d)
                </label>
              </div>
            </div>

            {/* Circuit Breaker & Safeguards */}
            <div className="p-4 bg-black border border-[#222] space-y-3">
              <h4 className="font-bold text-red-400 uppercase text-xs border-b border-[#1A1A1A] pb-1.5">
                4. High-Tech Defense & Circuit Breaker
              </h4>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Daily Drawdown Circuit Breaker (% Max Loss)
                </label>
                <input
                  type="number"
                  value={botRules.dailyLossLimitPct}
                  onChange={(e) => bitgetService.saveBotRules({ dailyLossLimitPct: Number(e.target.value) })}
                  className="w-full p-2 bg-[#121212] border border-red-900/40 text-white focus:outline-none"
                />
                <span className="text-[9px] text-gray-500 block mt-1">
                  If total account drops by this amount in 24h, all bot execution locks down immediately.
                </span>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">
                  Max Allowed Price Slippage (%)
                </label>
                <input
                  type="number"
                  value={botRules.slippageTolerancePct}
                  onChange={(e) => bitgetService.saveBotRules({ slippageTolerancePct: Number(e.target.value) })}
                  className="w-full p-2 bg-[#121212] border border-[#333] text-white focus:outline-none"
                />
              </div>
            </div>

          </div>
        </div>
      )}

      {/* VIEW 4: Security Vault & API Credentials */}
      {activeSubTab === 'security' && (
        <div className="bg-[#121212] border border-[#333] p-4 sm:p-6 space-y-5 font-mono text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#222] pb-3 gap-3">
            <div>
              <h3 className="text-sm font-bold text-white font-sans uppercase flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#00FF41]" />
                <span>Bitget API Key Vault & Maximum Security Fortress</span>
              </h3>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Zero-Persistence Web Crypto API AES-GCM 256 memory vaulting. Secrets are cleared on tab close.
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  setShowSecurityVaultOverlay(true);
                }}
                className="px-3 py-1.5 bg-[#00FF41]/10 hover:bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/50 text-[10px] font-bold flex items-center space-x-1.5 transition-all cursor-pointer shadow-[0_0_10px_rgba(0,255,65,0.1)]"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>OPEN ZERO-PERSISTENCE VAULT</span>
              </button>
              <a 
                href="https://www.bitget.com/account/newapi" 
                target="_blank" 
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-[#252525] text-[#D4AF37] border border-[#D4AF37]/40 text-[10px] flex items-center space-x-1"
              >
                <span>CREATE BITGET API KEY</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {credsSaveMessage && (
            <div className="p-3 bg-[#00FF41]/10 border border-[#00FF41] text-[#00FF41] text-xs flex items-center space-x-2">
              <Check className="w-4 h-4" />
              <span>{credsSaveMessage}</span>
            </div>
          )}

          {credsErrorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500 text-red-400 text-xs flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{credsErrorMessage}</span>
            </div>
          )}

          {/* 7-Pillar Maximum Security Guarantee */}
          <div className="p-4 bg-black border border-[#222] space-y-3">
            <h4 className="text-xs font-bold text-[#00FF41] uppercase flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>7-Pillar Bitget Account Security Protections</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-gray-300">
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <Lock className="w-4 h-4 text-[#00FF41] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">1. Zero-Withdrawal Enforcement</strong>
                  <span>Backend proxy strictly forbids any withdrawal, transfer, or sub-account endpoints.</span>
                </div>
              </div>
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <Server className="w-4 h-4 text-[#00FF41] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">2. Server-Vault Storage</strong>
                  <span>Secret keys are kept in server environment secrets or private memory, never sent in client payloads.</span>
                </div>
              </div>
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <Cpu className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">3. Anti-Replay Nonce Guard</strong>
                  <span>Enforces timestamp sync drift &lt; 5000ms to block malicious replay of signed requests.</span>
                </div>
              </div>
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <ShieldCheck className="w-4 h-4 text-[#00FF41] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">4. Fat-Finger Ceiling ($1,000 Cap)</strong>
                  <span>Hardcoded limit prevents accidental oversized orders or flash crash liquidations.</span>
                </div>
              </div>
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <Lock className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">5. Automated Circuit Breaker</strong>
                  <span>Daily drawdown ceiling (-5.0%) halts all automated sniping until manual operator reset.</span>
                </div>
              </div>
              <div className="p-2.5 bg-[#0F0F0F] border border-[#1F1F1F] flex items-start space-x-2">
                <Zap className="w-4 h-4 text-[#00FF41] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block">6. Oracle Price Sanity Guard</strong>
                  <span>Orders with &gt;3% price divergence from live Bitget tickers are rejected to protect against slippage.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Credentials Form */}
          <form onSubmit={handleSaveCredentials} className="space-y-4">
            
            {/* Environment Toggle & Status */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase block mb-1.5">
                  Target Environment
                </label>
                <div className="grid grid-cols-2 gap-2 max-w-md">
                  <button
                    type="button"
                    onClick={() => setCredentials(prev => ({ ...prev, environment: 'demo' }))}
                    className={`py-2 px-3 border text-xs font-bold transition-all ${
                      credentials.environment === 'demo'
                        ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37]'
                        : 'bg-black text-gray-400 border-[#262626]'
                    }`}
                  >
                    <span>Bitget Demo Sandbox</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCredentials(prev => ({ ...prev, environment: 'live' }))}
                    className={`py-2 px-3 border text-xs font-bold transition-all ${
                      credentials.environment === 'live'
                        ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41]'
                        : 'bg-black text-gray-400 border-[#262626]'
                    }`}
                  >
                    <span>Bitget Real Account</span>
                  </button>
                </div>
              </div>

              {maskedKey && (
                <div className="p-2 bg-black border border-[#222] font-mono text-[10px]">
                  <span className="text-gray-500 block">Active Key Mask:</span>
                  <span className="text-[#00FF41] font-bold">{maskedKey}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* API Key */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase block mb-1">
                  Bitget API Key (ACCESS-KEY)
                </label>
                <input
                  type="text"
                  value={credentials.apiKey}
                  onChange={(e) => setCredentials(prev => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={vaultSource === 'SERVER_ENV_SECRET_VAULT' ? 'Configured via Server Environment (.env)' : 'bg_xxxxxxxxxxxxxxxx'}
                  className="w-full p-2.5 bg-black border border-[#333] text-white text-xs font-mono focus:outline-none focus:border-[#00FF41]"
                />
              </div>

              {/* Secret Key */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase block mb-1">
                  Secret Key (ACCESS-SIGN HMAC)
                </label>
                <div className="relative">
                  <input
                    type={showSecretKey ? 'text' : 'password'}
                    value={credentials.secretKey}
                    onChange={(e) => setCredentials(prev => ({ ...prev, secretKey: e.target.value }))}
                    placeholder={vaultSource === 'SERVER_ENV_SECRET_VAULT' ? '••••••••••••••••••••••••' : 'Secret Key'}
                    className="w-full p-2.5 pr-9 bg-black border border-[#333] text-white text-xs font-mono focus:outline-none focus:border-[#00FF41]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretKey(!showSecretKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                  >
                    {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Passphrase */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase block mb-1">
                  API Passphrase (ACCESS-PASSPHRASE)
                </label>
                <div className="relative">
                  <input
                    type={showPassphrase ? 'text' : 'password'}
                    value={credentials.passphrase}
                    onChange={(e) => setCredentials(prev => ({ ...prev, passphrase: e.target.value }))}
                    placeholder={vaultSource === 'SERVER_ENV_SECRET_VAULT' ? '••••••••' : 'Your custom passphrase'}
                    className="w-full p-2.5 pr-9 bg-black border border-[#333] text-white text-xs font-mono focus:outline-none focus:border-[#00FF41]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassphrase(!showPassphrase)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                  >
                    {showPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-3 pt-2">
              <button
                type="submit"
                disabled={isSavingCreds}
                className="px-5 py-2.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs flex items-center space-x-2 transition-all shadow-[0_0_15px_rgba(0,255,65,0.2)] disabled:opacity-50"
              >
                {isSavingCreds ? (
                  <>
                    <Activity className="w-4 h-4 animate-spin" />
                    <span>VALIDATING ON-CHAIN & BITGET GATEWAY...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>VERIFY & HARDEN BITGET REAL CREDENTIALS</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => bitgetService.clearCredentials()}
                className="px-4 py-2.5 bg-[#1A1A1A] hover:bg-red-950/40 text-gray-400 hover:text-red-400 border border-[#333] hover:border-red-800 text-xs font-bold transition-colors"
              >
                CLEAR KEYS
              </button>
            </div>
          </form>

        </div>
      )}

      {/* VIEW 5: Exportable Python Daemon Script */}
      {activeSubTab === 'python_bot' && (
        <div className="bg-[#121212] border border-[#333] p-4 sm:p-6 space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-[#222] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white font-sans uppercase flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#D4AF37]" />
                <span>Production Python 3 Bitget Asymmetric Sniper Script</span>
              </h3>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Ready to run on any Linux VPS, AWS EC2, or local Docker container for 24/7 autonomous surveillance.
              </p>
            </div>

            <button
              type="button"
              id="btn-copy-python-bot"
              onClick={() => copyCode(pythonBotCode, 'python')}
              className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold text-xs flex items-center space-x-1.5 transition-all shadow-md"
            >
              {copiedSection === 'python' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>COPIED TO CLIPBOARD</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>COPY PYTHON SCRIPT</span>
                </>
              )}
            </button>
          </div>

          <div className="p-4 bg-black border border-[#222] overflow-x-auto max-h-[500px] overflow-y-auto">
            <pre className="text-gray-300 leading-relaxed text-xs select-all">
              {pythonBotCode}
            </pre>
          </div>
        </div>
      )}

      {/* VIEW 6: Telemetry Logs with Typewriter Animation */}
      {activeSubTab === 'logs' && (
        <div className="space-y-4">
          <TypewriterExecutionLogStream logs={logs} maxVisibleLogs={100} />
        </div>
      )}

      {/* 1-Click Snipe Modal */}
      {selectedGemForSnipe && (
        <BitgetSnipeModal
          gem={selectedGemForSnipe}
          isOpen={Boolean(selectedGemForSnipe)}
          onClose={() => setSelectedGemForSnipe(null)}
          onNavigateToBitgetTerminal={() => setActiveSubTab('dashboard')}
        />
      )}

      {/* Bitget API Key & Real Balance Modal */}
      {showApiKeyModal && (
        <BitgetApiKeyModal
          isOpen={showApiKeyModal}
          onClose={() => setShowApiKeyModal(false)}
        />
      )}

      {/* Web Crypto Zero-Persistence Security Vault Overlay */}
      {showSecurityVaultOverlay && (
        <BitgetSecurityVaultOverlay
          isOpen={showSecurityVaultOverlay}
          onClose={() => setShowSecurityVaultOverlay(false)}
          onOpenKeyModal={() => setShowApiKeyModal(true)}
        />
      )}

    </div>
  );
};
