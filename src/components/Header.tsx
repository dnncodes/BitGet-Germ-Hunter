import React, { useState, useEffect } from 'react';
import { 
  Radar, 
  ShieldCheck, 
  Activity, 
  Zap, 
  Sparkles, 
  Search, 
  Send, 
  Terminal,
  ExternalLink,
  Flame,
  Trophy,
  History,
  Fuel,
  SlidersHorizontal,
  Settings,
  Key,
  Compass,
  Crown,
  ShieldAlert,
  BarChart3,
  LogIn,
  LogOut
} from 'lucide-react';
import { NarrativeVelocityChart } from './NarrativeVelocityChart';
import { gasSettingsService, GasAlertSettings } from '../utils/gasSettings';
import { GasSettingsModal } from './GasSettingsModal';
import { BitgetConnectionStatusIndicator } from './BitgetConnectionStatusIndicator';
import { BitgetApiKeyModal } from './BitgetApiKeyModal';
import { DrawdownMonitor } from './DrawdownMonitor';
import { HeaderSecureBalance } from './HeaderSecureBalance';
import { bitgetService, fetchBitgetBalance } from '../utils/bitgetService';
import { monetizationService } from '../utils/monetizationConfig';
import { reviewQueueService } from '../utils/reviewQueueService';
import { haptic } from '../utils/hapticFeedback';
import { useFirebase } from '../contexts/FirebaseContext';
import { DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig, ScanRun } from '../engine/scanTypes';

interface HeaderProps {
  activeTab: 'radar' | 'assets' | 'whale_watch' | 'telegram' | 'sleuth' | 'bitget' | 'security' | 'portfolio' | 'eliminations' | 'architecture' | 'auditor' | 'history';
  setActiveTab: (tab: 'radar' | 'assets' | 'whale_watch' | 'telegram' | 'sleuth' | 'bitget' | 'security' | 'portfolio' | 'eliminations' | 'architecture' | 'auditor' | 'history') => void;
  onTriggerScan: () => void;
  isScanning: boolean;
  totalGems: number;
  scanConfig?: ScanConfig;
  snapshots?: GermSnapshot[];
  scanRun?: ScanRun | null;
  onOpenOnboarding?: () => void;
  onOpenMonetization?: () => void;
  onOpenReviewQueue?: () => void;
  onOpenDiscrepancyDashboard?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onTriggerScan,
  isScanning,
  totalGems,
  scanConfig = DEFAULT_SCAN_CONFIG,
  snapshots = [],
  scanRun = null,
  onOpenOnboarding,
  onOpenMonetization,
  onOpenReviewQueue,
  onOpenDiscrepancyDashboard
}) => {
  const [showGasSettings, setShowGasSettings] = useState(false);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [gasSettings, setGasSettings] = useState<GasAlertSettings>(gasSettingsService.getSettings());
  const [isRealAccount, setIsRealAccount] = useState<boolean>(bitgetService.getIsRealAccountActive());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [isFetchingBalance, setIsFetchingBalance] = useState<boolean>(false);
  const [pendingReviewCount, setPendingReviewCount] = useState<number>(0);
  const { user, isAdmin, isSigningIn, authError, loginWithGoogle, logout } = useFirebase();

  useEffect(() => {
    reviewQueueService.getPending().then(items => setPendingReviewCount(items.length)).catch(() => {});
  }, []);

  useEffect(() => {
    const unsubGas = gasSettingsService.subscribe((updated) => {
      setGasSettings(updated);
    });
    const unsubBitget = bitgetService.subscribe(() => {
      setIsRealAccount(bitgetService.getIsRealAccountActive());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
    });

    // Run connection diagnostic check and fetch live USDT balance if diagnostic passes
    const syncLiveBitgetBalance = async () => {
      setIsFetchingBalance(true);
      try {
        const usdt = await fetchBitgetBalance();
        setAvailableUsdt(usdt);
        setIsRealAccount(bitgetService.getIsRealAccountActive());
      } catch (e) {
        console.warn('Initial Bitget balance diagnostic sync completed with fallback.', e);
      } finally {
        setIsFetchingBalance(false);
      }
    };

    syncLiveBitgetBalance();

    // Periodic sync every 30 seconds
    const interval = setInterval(() => {
      fetchBitgetBalance().catch(() => {});
    }, 30000);

    return () => {
      unsubGas();
      unsubBitget();
      clearInterval(interval);
    };
  }, []);

  return (
    <header id="main-header" className="w-full max-w-full border-b border-[#333] bg-[#0A0A0A] sticky top-0 z-50 overflow-x-clip">
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between min-h-[3rem] sm:h-12 py-1.5 sm:py-0 border-b border-[#222] gap-2 min-w-0">
          
          {/* Brand & Identity */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            <div className="bg-[#D4AF37] text-black px-2 py-1 font-bold text-xs font-mono tracking-tighter shadow-sm flex items-center gap-1.5 shrink-0">
              <Radar className="w-3.5 h-3.5 text-black shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">GOLDEN GERM HUNTER v3.2</span>
              <span className="sm:hidden font-extrabold tracking-tight text-[10px] whitespace-nowrap">GERM v3.2</span>
            </div>
            
            <div className="hidden xl:flex items-center space-x-2 border-l border-[#333] pl-3">
              <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></div>
              <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider whitespace-nowrap">
                Live Multi-Chain Quantitative Engine
              </span>
            </div>
          </div>

          {/* Action trigger group */}
          <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
            {/* Tablet Bitget Key Button */}
            <button
              id="btn-header-bitget-key-mobile"
              onClick={() => {
                haptic.playTerminalBlip('click');
                setShowApiKeyModal(true);
              }}
              className={`hidden md:flex xl:hidden px-2 py-1 border font-mono text-[10px] items-center space-x-1 cursor-pointer transition-all ${
                isRealAccount 
                  ? 'bg-[#00FF41]/10 border-[#00FF41]/50 text-[#00FF41]' 
                  : 'bg-[#141414] border-[#333] hover:border-[#D4AF37] text-[#D4AF37]'
              }`}
              title="Bitget API Keys & Zero-Persistence Gateway"
            >
              <Key className="w-3 h-3 shrink-0" />
              <span className="font-bold text-[9px]">
                {isRealAccount ? `$${availableUsdt >= 1000 ? (availableUsdt/1000).toFixed(1) + 'k' : Math.round(availableUsdt)}` : 'KEY'}
              </span>
            </button>

            {/* Small Screen Bitget Indicator */}
            <div className="hidden sm:block xl:hidden shrink-0">
              <BitgetConnectionStatusIndicator 
                compact 
                onNavigateToBitget={() => setActiveTab('bitget')} 
                onOpenApiKeyModal={() => setShowApiKeyModal(true)}
              />
            </div>

            {onOpenOnboarding && (
              <button
                id="btn-open-onboarding-header"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  onOpenOnboarding();
                }}
                className="p-1 sm:px-2.5 sm:py-1.5 bg-[#141414] hover:bg-[#202020] text-gray-300 hover:text-[#D4AF37] font-mono text-xs border border-[#333] hover:border-[#D4AF37] flex items-center space-x-1 sm:space-x-1.5 transition-all cursor-pointer shrink-0"
                title="3-Step Institutional Terminal Onboarding Guide"
              >
                <Compass className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span className="hidden sm:inline text-xs">GUIDE</span>
              </button>
            )}

            {onOpenMonetization && (
              <button
                id="btn-open-monetization-header"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  onOpenMonetization();
                }}
                className={`p-1 sm:px-2.5 sm:py-1.5 font-mono text-xs border flex items-center space-x-1 sm:space-x-1.5 transition-all cursor-pointer shrink-0 ${
                  monetizationService.getActiveTier() !== 'free'
                    ? 'bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#D4AF37] border-[#D4AF37]/60'
                    : 'bg-[#141414] hover:bg-[#202020] text-gray-300 hover:text-white border-[#333]'
                }`}
                title="Account Tier, Daily AI Scan Quotas & Bitget 20% Fee Rebates"
              >
                <Crown className={`w-3.5 h-3.5 shrink-0 ${monetizationService.getActiveTier() !== 'free' ? 'text-[#D4AF37]' : 'text-gray-400'}`} />
                <span className="hidden sm:inline text-xs font-bold uppercase">
                  {monetizationService.getActiveTier() !== 'free' 
                    ? monetizationService.getActiveTier() 
                    : `${monetizationService.getScanUsage().remaining}/10 SCANS`}
                </span>
              </button>
            )}

            {onOpenDiscrepancyDashboard && (
              <button
                id="btn-open-discrepancy-dashboard-header"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  onOpenDiscrepancyDashboard();
                }}
                className="p-1 sm:px-2.5 sm:py-1.5 bg-[#141414] hover:bg-[#202020] text-gray-300 hover:text-[#00FF41] font-mono text-xs border border-[#333] hover:border-[#00FF41]/60 flex items-center space-x-1 sm:space-x-1.5 transition-all cursor-pointer shrink-0"
                title="Data Discrepancy Dashboard & Free Multi-Source Telemetry (DexScreener, CoinGecko Free, DefiLlama, GoPlus, Token Unlocks, GitHub, On-Chain RPC)"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                <span className="hidden md:inline text-xs">DISCREPANCIES</span>
              </button>
            )}

            {onOpenReviewQueue && (
              <button
                id="btn-open-review-queue-header"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  onOpenReviewQueue();
                }}
                className="p-1 sm:px-2.5 sm:py-1.5 bg-[#141414] hover:bg-[#202020] text-gray-300 hover:text-amber-400 font-mono text-xs border border-[#333] hover:border-amber-400/60 flex items-center space-x-1 sm:space-x-1.5 transition-all cursor-pointer shrink-0 relative"
                title="Admin Manual Review Queue & Token Quarantine Terminal"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden md:inline text-xs">REVIEW QUEUE</span>
                {pendingReviewCount > 0 && (
                  <span className="px-1 py-0.2 bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold rounded">
                    {pendingReviewCount}
                  </span>
                )}
              </button>
            )}

            {/* Firebase Cloud Auth Account Status */}
            {user ? (
              <div className="flex items-center space-x-1 bg-[#141414] border border-[#00FF41]/40 px-2 py-1 font-mono text-[10px] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF41]"></span>
                <span className="hidden sm:inline text-gray-200 max-w-[90px] truncate">
                  {user.displayName || user.email?.split('@')[0] || 'Synced'}
                </span>
                {isAdmin && (
                  <span className="text-[8px] px-1 bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-bold">
                    ADMIN
                  </span>
                )}
                <button
                  onClick={() => logout()}
                  className="text-gray-400 hover:text-red-400 ml-1 cursor-pointer"
                  title={`Signed in as ${user.email}. Click to sign out.`}
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <>
              <button
                id="btn-firebase-google-signin"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  loginWithGoogle();
                }}
                disabled={isSigningIn}
                className="p-1 sm:px-2.5 sm:py-1.5 bg-[#141414] hover:bg-[#1E1E1E] text-gray-200 hover:text-[#00FF41] font-mono text-xs border border-[#333] hover:border-[#00FF41]/60 flex items-center space-x-1 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                title="Sign in with Google to sync watchlists, Bitget trade history & admin queue via Firebase Cloud"
              >
                <LogIn className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                <span className="hidden sm:inline text-xs font-bold">CLOUD SYNC</span>
              </button>
              {authError && (
                <span
                  role="alert"
                  data-testid="auth-error"
                  className="max-w-[260px] text-[10px] leading-tight text-red-400 font-mono"
                >
                  {authError}
                </span>
              )}
              </>
            )}

            <button
              id="btn-open-settings-header"
              onClick={() => setShowGasSettings(true)}
              className="p-1 sm:px-2.5 sm:py-1.5 bg-[#141414] hover:bg-[#202020] text-gray-300 hover:text-white font-mono text-xs border border-[#333] hover:border-[#D4AF37] flex items-center space-x-1 sm:space-x-1.5 transition-all cursor-pointer shrink-0"
              title="Settings & Network Gas Friction Alerts"
            >
              <Settings className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span className="hidden sm:inline text-xs">SETTINGS</span>
            </button>

            <button
              id="btn-scan-deep"
              onClick={() => {
                haptic.triggerVisualFlash('btn-scan-deep', 'scan');
                onTriggerScan();
              }}
              disabled={isScanning}
              className="px-2 sm:px-3.5 py-1 sm:py-1.5 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold font-mono text-[10px] sm:text-xs transition-all flex items-center space-x-1 sm:space-x-1.5 disabled:opacity-50 border border-[#D4AF37] cursor-pointer shrink-0 shadow-sm"
            >
              {isScanning ? (
                <>
                  <Activity className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin text-black shrink-0" />
                  <span className="tracking-tight hidden sm:inline">SCANNING NODES...</span>
                  <span className="tracking-tight sm:hidden">SCANNING</span>
                </>
              ) : (
                <>
                  <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-black shrink-0" />
                  <span className="tracking-tight hidden sm:inline">RUN DEEP SCAN</span>
                  <span className="tracking-tight sm:hidden">SCAN</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dedicated Desktop Quick Metrics Bar (No Row-1 Overlap) */}
        <div className="hidden xl:flex items-center justify-between py-1.5 border-b border-[#1E242E] text-[10px] font-mono tabular-nums text-gray-400 gap-2">
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1.5 bg-[#121212] px-2 py-1 border border-[#D4AF37]/40">
              <span className="text-gray-500">PRICE_CEIL:</span>
              <span className="text-[#D4AF37] font-bold">≤${scanConfig.maxPriceUsd.toFixed(2)}</span>
            </div>
            <div className="flex items-center space-x-1.5 bg-[#121212] px-2 py-1 border border-[#2A313D]">
              <span className="text-gray-500">MC_CAP_CEIL:</span>
              <span className="text-[#D4AF37] font-bold">${Math.round(scanConfig.maxMarketCapUsd / 1_000_000)}M</span>
            </div>
            <div className="flex items-center space-x-1.5 bg-[#121212] px-2 py-1 border border-[#2A313D]">
              <span className="text-gray-500">LIQ_FLOOR:</span>
              <span className="text-emerald-400 font-bold">${Math.round(scanConfig.minLiquidityUsd / 1_000)}K</span>
            </div>
            <button
              id="btn-header-gas-settings"
              onClick={() => setShowGasSettings(true)}
              className="flex items-center space-x-1.5 bg-[#121212] hover:bg-[#1A1A1A] px-2 py-1 border border-[#2A313D] hover:border-[#D4AF37] text-gray-300 transition-all cursor-pointer group"
              title="Configure Network Gas Fee Limit & Threshold Alert in Settings"
            >
              <Fuel className="w-3 h-3 text-[#D4AF37]" />
              <span className="text-gray-500">MAX_GAS_LIMIT:</span>
              <span className="text-emerald-400 font-bold">
                ${gasSettings.maxGasFeeUsdThreshold.toFixed(2)}
              </span>
              <SlidersHorizontal className="w-2.5 h-2.5 text-gray-500 ml-0.5" />
            </button>
            <div className="flex items-center space-x-1.5 bg-[#121212] px-2 py-1 border border-[#2A313D]">
              <span className="text-gray-500">QUALIFIED:</span>
              <span className="text-white font-bold">{totalGems}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <HeaderSecureBalance 
              onOpenApiKeyModal={() => setShowApiKeyModal(true)}
              onNavigateToBitget={() => setActiveTab('bitget')}
            />
            <BitgetConnectionStatusIndicator 
              onNavigateToBitget={() => setActiveTab('bitget')} 
              onOpenApiKeyModal={() => setShowApiKeyModal(true)}
            />
            <DrawdownMonitor onOpenBitgetTerminal={() => setActiveTab('bitget')} />
          </div>
        </div>

        {/* Navigation Tabs - Responsive Scroll Container with Gradient Indicators */}
        <div className="relative w-full overflow-hidden">
          <div className="flex items-center space-x-1 py-1.5 overflow-x-auto no-scrollbar scroll-smooth text-[11px] font-mono w-full">
            <button
              id="tab-radar"
              onClick={() => setActiveTab('radar')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'radar'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Golden Germs [{totalGems}]</span>
            </button>

            {/* New Golden Assets Germs Tab */}
            <button
              id="tab-assets"
              onClick={() => setActiveTab('assets')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'assets'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold shadow-[0_0_10px_rgba(0,255,65,0.2)]'
                  : 'text-gray-400 hover:text-[#00FF41] border-transparent hover:border-[#00FF41]/30 hover:bg-[#121212]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00FF41]" />
              <span className="font-bold">Golden Assets [5 Stocks]</span>
              <span className="text-[8px] px-1 py-0.2 bg-[#00FF41]/20 text-[#00FF41] font-bold">AI EQUITIES</span>
            </button>

            {/* Whale Watch & Smart Money Flow Hub */}
            <button
              id="tab-whale-watch"
              onClick={() => setActiveTab('whale_watch')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'whale_watch'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold shadow-[0_0_10px_rgba(0,255,65,0.2)]'
                  : 'text-gray-400 hover:text-[#00FF41] border-transparent hover:border-[#00FF41]/40 hover:bg-[#121212]'
              }`}
            >
              <span className="text-sm leading-none">🐋</span>
              <span className="font-bold text-white">Whale Watch (&gt;$100k)</span>
              <span className="text-[8px] px-1 py-0.2 bg-[#00FF41]/20 text-[#00FF41] font-bold">ON-CHAIN</span>
            </button>

            <button
              id="tab-telegram"
              onClick={() => setActiveTab('telegram')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'telegram'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Send className="w-3.5 h-3.5 text-blue-400" />
              <span>Telegram Bot &amp; Dispatch</span>
            </button>

            <button
              id="tab-sleuth"
              onClick={() => setActiveTab('sleuth')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'sleuth'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-purple-400" />
              <span>Custom Token Sleuth</span>
            </button>

            <button
              id="tab-bitget"
              onClick={() => setActiveTab('bitget')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'bitget'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold shadow-[0_0_10px_rgba(0,255,65,0.2)]'
                  : 'text-gray-400 hover:text-[#00FF41] border-transparent hover:border-[#00FF41]/40 hover:bg-[#121212]'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-[#00FF41] fill-[#00FF41]" />
              <span className="font-bold text-white">Bitget Automation Suite</span>
              <span className="text-[9px] px-1 py-0.2 bg-[#00FF41]/20 text-[#00FF41] font-bold">V2 API</span>
            </button>

            {/* New Institutional Security & WebCrypto Vault Tab */}
            <button
              id="tab-security"
              onClick={() => setActiveTab('security')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold shadow-[0_0_10px_rgba(0,255,65,0.2)]'
                  : 'text-gray-400 hover:text-[#00FF41] border-transparent hover:border-[#00FF41]/40 hover:bg-[#121212]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />
              <span className="font-bold text-white">Security & Vault</span>
              <span className="text-[8px] px-1 py-0.2 bg-[#00FF41]/20 text-[#00FF41] font-bold">v3.1 HARDENED</span>
            </button>

            <button
              id="tab-portfolio"
              onClick={() => setActiveTab('portfolio')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'portfolio'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>Risk & Sizing Matrix</span>
            </button>

            <button
              id="tab-eliminations"
              onClick={() => setActiveTab('eliminations')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'eliminations'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-red-400" />
              <span>Elimination Log (Passed)</span>
            </button>

            <button
              id="tab-architecture"
              onClick={() => setActiveTab('architecture')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'architecture'
                  ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Architecture & Python Stack</span>
            </button>

            <button
              id="tab-auditor"
              onClick={() => setActiveTab('auditor')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'auditor'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>QA Auditor (5-Layer Live Verifier)</span>
            </button>

            <button
              id="tab-history"
              onClick={() => setActiveTab('history')}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 border transition-all flex items-center space-x-1.5 uppercase cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-[#1A1A1A] text-[#00FF41] border-[#00FF41] font-bold'
                  : 'text-gray-400 hover:text-white border-transparent hover:border-[#333] hover:bg-[#121212]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>Outcome & Post-Mortem Tracker</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Multi-Chain Scan Distribution Banner */}
      <NarrativeVelocityChart snapshots={snapshots} scanRun={scanRun} />

      {/* Gas Settings Modal */}
      {showGasSettings && (
        <GasSettingsModal
          isOpen={showGasSettings}
          onClose={() => setShowGasSettings(false)}
        />
      )}

      {/* Bitget API Key & Real Balance Modal */}
      {showApiKeyModal && (
        <BitgetApiKeyModal
          isOpen={showApiKeyModal}
          onClose={() => setShowApiKeyModal(false)}
          onNavigateToBitget={() => setActiveTab('bitget')}
        />
      )}
    </header>
  );
};
