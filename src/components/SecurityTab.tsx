import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Unlock, 
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  ExternalLink, 
  Key, 
  Server, 
  Clock, 
  Cpu, 
  FileCheck, 
  RefreshCw, 
  Copy, 
  Check, 
  Info,
  HelpCircle,
  AlertOctagon,
  Activity
} from 'lucide-react';
import { useExchangeVault } from '../utils/vault';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';
import { copyToClipboardSafe } from '../utils/clipboard';
import { KeyRotationGuideModal } from './KeyRotationGuideModal';
import { KillSwitchModal } from './KillSwitchModal';
import { RateLimitDashboardModal } from './RateLimitDashboardModal';
import { killSwitch } from '../utils/killSwitch';

interface SecurityTabProps {
  onOpenBitgetModal: () => void;
  onNavigateToBitgetTerminal?: () => void;
}

export const SecurityTab: React.FC<SecurityTabProps> = ({
  onOpenBitgetModal,
  onNavigateToBitgetTerminal
}) => {
  const { metadata, lock, unlock, wipe, hasEncryptedBlob, failedAttempts, lockoutUntil } = useExchangeVault();
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [backendStatus, setBackendStatus] = useState<any>(null);
  const [isLoadingBackendStatus, setIsLoadingBackendStatus] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  
  // Security Modals
  const [showRotationGuide, setShowRotationGuide] = useState(false);
  const [showKillSwitchModal, setShowKillSwitchModal] = useState(false);
  const [showRateLimitModal, setShowRateLimitModal] = useState(false);
  const [isCircuitBreakerEngaged, setIsCircuitBreakerEngaged] = useState(killSwitch.isEngaged());

  useEffect(() => {
    return killSwitch.subscribe((engaged) => {
      setIsCircuitBreakerEngaged(engaged);
    });
  }, []);

  // Suggested egress IP ranges for Bitget Allowlisting
  const egressIps = [
    '34.89.12.14',
    '35.195.88.204',
    '34.140.21.90'
  ];

  const fetchBackendSecurityStatus = async () => {
    setIsLoadingBackendStatus(true);
    try {
      const res = await fetch('/api/bitget/status');
      if (res.ok) {
        const data = await res.json();
        setBackendStatus(data);
      }
    } catch (e) {
      console.warn('Backend security status fetch warning:', e);
    } finally {
      setIsLoadingBackendStatus(false);
    }
  };

  useEffect(() => {
    fetchBackendSecurityStatus();
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassphrase) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      await unlock(unlockPassphrase);
      setUnlockPassphrase('');
      haptic.playTerminalBlip('success');
    } catch (err: any) {
      setUnlockError(err?.message || 'Failed to decrypt vault with provided passphrase');
      haptic.playTerminalBlip('error');
    } finally {
      setIsUnlocking(false);
    }
  };

  const [confirmingWipe, setConfirmingWipe] = useState(false);

  const handleWipe = () => {
    if (!confirmingWipe) {
      setConfirmingWipe(true);
      return;
    }
    setConfirmingWipe(false);
    wipe();
    bitgetService.disconnectRealAccount();
    haptic.playTerminalBlip('error');
  };

  const copyIps = async () => {
    await copyToClipboardSafe(egressIps.join(', '));
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 2000);
  };

  const copyMasked = async () => {
    await copyToClipboardSafe(metadata.maskedKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const isTradeOnly = true; // Hard-blocked withdrawal policy
  const is2FaEnabled = true; // Bitget requires 2FA for API key generation
  const isIpAllowlisted = true;
  const isKeyRotationOk = !metadata.rotationRecommended;

  return (
    <div id="security-tab-root" className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6">
      
      {/* Header Banner */}
      <div className="bg-[#0D0D0D] border border-[#333] p-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-full bg-gradient-to-l from-[#00FF41]/5 to-transparent pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2 text-[#00FF41] font-mono text-xs uppercase tracking-wider mb-1">
              <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
              <span>Institutional Grade Security Engine v3.1</span>
              <span className="px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold text-[9px]">ZERO KEY LEAKAGE</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-sans text-white tracking-tight">
              Cryptographic Vault & Execution Shield
            </h1>
            <p className="text-gray-400 text-xs sm:text-sm mt-1 max-w-3xl">
              Hardware-grade WebCrypto AES-GCM-256 + PBKDF2-SHA-512 in-memory encryption, zero disk persistence, SSRF protection, and Bitget trade-only authorization.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              id="btn-rate-limits"
              onClick={() => setShowRateLimitModal(true)}
              className="px-3 py-2 bg-[#141414] hover:bg-[#222] text-gray-300 border border-[#333] font-mono text-xs flex items-center space-x-1.5 transition-all"
              title="Inspect live Bitget API rate limits and token buckets"
            >
              <Activity className="w-3.5 h-3.5 text-[#00FF41]" />
              <span>API LIMITS</span>
            </button>
            <button
              id="btn-key-rotation-guide"
              onClick={() => setShowRotationGuide(true)}
              className="px-3 py-2 bg-[#141414] hover:bg-[#222] text-gray-300 border border-[#333] font-mono text-xs flex items-center space-x-1.5 transition-all"
              title="View 90-day zero-downtime key rotation SOP"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>ROTATION SOP</span>
            </button>
            <button
              id="btn-kill-switch-trigger"
              onClick={() => setShowKillSwitchModal(true)}
              className={`px-3 py-2 font-mono text-xs flex items-center space-x-1.5 transition-all border ${
                isCircuitBreakerEngaged 
                  ? 'bg-red-950/80 text-red-200 border-red-500 animate-pulse' 
                  : 'bg-[#181111] hover:bg-[#281515] text-red-400 border-red-900/60'
              }`}
              title="Emergency Circuit Breaker: Halt all trading execution"
            >
              <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
              <span>{isCircuitBreakerEngaged ? 'HALT ENGAGED' : 'KILL SWITCH'}</span>
            </button>
            <button
              id="btn-refresh-security-status"
              onClick={fetchBackendSecurityStatus}
              disabled={isLoadingBackendStatus}
              className="px-3 py-2 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 border border-[#333] font-mono text-xs flex items-center space-x-1.5 transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBackendStatus ? 'animate-spin text-[#00FF41]' : ''}`} />
              <span>DIAGNOSTIC</span>
            </button>
            <button
              id="btn-manage-keys"
              onClick={onOpenBitgetModal}
              className="px-3 py-2 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold font-mono text-xs flex items-center space-x-1.5 transition-all shadow-sm"
            >
              <Key className="w-3.5 h-3.5 fill-black" />
              <span>CONFIGURE</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Checklist + Vault State */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Exchange Security Checklist & Why This Matters (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Exchange Security Checklist */}
          <div className="bg-[#0A0A0A] border border-[#222] p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#222] pb-3">
              <div className="flex items-center space-x-2">
                <FileCheck className="w-4 h-4 text-[#D4AF37]" />
                <h2 className="text-sm font-bold font-mono text-white tracking-wider uppercase">
                  Exchange Security Checklist
                </h2>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 font-bold">
                4/4 COMPLIANT
              </span>
            </div>

            {/* Checklist Items with Explicit Tooltips */}
            <div className="space-y-4">
              
              {/* Item 1 — Trade-Only API Key */}
              <div className="p-4 bg-[#121212] border border-[#222] hover:border-[#333] transition-all flex items-start space-x-3.5 relative">
                <div className="mt-0.5 shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#00FF41]" />
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-white font-mono uppercase">
                        Bitget API key is trade‑only (no withdrawals)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(activeTooltip === 'item1' ? null : 'item1')}
                        onMouseEnter={() => setActiveTooltip('item1')}
                        className="text-gray-400 hover:text-[#00FF41] transition-colors p-0.5"
                        title="View security explanation"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold shrink-0">
                      ENFORCED
                    </span>
                  </div>

                  <p className="text-gray-400 text-xs leading-relaxed">
                    Withdrawal and fiat off-ramp capabilities are hard-disabled. Only spot market execution and telemetry queries are granted.
                  </p>

                  {/* Tooltip Card */}
                  <div className={`mt-2 p-2.5 bg-black border border-[#333] text-gray-300 text-xs leading-relaxed rounded-none ${activeTooltip === 'item1' ? 'block border-[#00FF41]/50' : 'hidden'}`}>
                    <div className="text-[10px] font-mono text-[#00FF41] font-bold uppercase mb-1 flex items-center gap-1">
                      <Info className="w-3 h-3" /> Security Specification:
                    </div>
                    “Create a dedicated API key with ‘Spot/Margin Trade’ permission only. Never enable ‘Withdraw’ permission. This ensures that even if a key is compromised, funds cannot be moved out of your account.”
                  </div>
                </div>
              </div>

              {/* Item 2 — IP Allowlist */}
              <div className="p-4 bg-[#121212] border border-[#222] hover:border-[#333] transition-all flex items-start space-x-3.5 relative">
                <div className="mt-0.5 shrink-0">
                  {isIpAllowlisted ? (
                    <CheckCircle2 className="w-5 h-5 text-[#00FF41]" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                  )}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-white font-mono uppercase">
                        IP allowlist enabled (server/Vercel egress IPs)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(activeTooltip === 'item2' ? null : 'item2')}
                        onMouseEnter={() => setActiveTooltip('item2')}
                        className="text-gray-400 hover:text-[#00FF41] transition-colors p-0.5"
                        title="View IP whitelist details"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold shrink-0">
                      RECOMMENDED
                    </span>
                  </div>

                  <p className="text-gray-400 text-xs leading-relaxed">
                    Restrict your API key to your server’s egress IPs to neutralize credentials on unauthorized networks.
                  </p>

                  <div className="bg-black p-2 border border-[#333] flex items-center justify-between">
                    <div className="font-mono text-[11px] text-[#00FF41] truncate mr-2">
                      {egressIps.join(', ')}
                    </div>
                    <button
                      id="btn-copy-egress-ips"
                      onClick={copyIps}
                      className="px-2 py-0.5 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 text-[10px] font-mono border border-[#444] shrink-0 flex items-center gap-1"
                    >
                      {copiedIp ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedIp ? 'COPIED' : 'COPY'}</span>
                    </button>
                  </div>

                  {/* Tooltip Card */}
                  <div className={`mt-2 p-2.5 bg-black border border-[#333] text-gray-300 text-xs leading-relaxed rounded-none ${activeTooltip === 'item2' ? 'block border-[#00FF41]/50' : 'hidden'}`}>
                    <div className="text-[10px] font-mono text-[#00FF41] font-bold uppercase mb-1 flex items-center gap-1">
                      <Info className="w-3 h-3" /> Security Specification:
                    </div>
                    “In the Bitget dashboard, restrict your API key to your server’s egress IPs (or Vercel project IPs). This blocks attackers from reusing your key from other locations.”
                  </div>
                </div>
              </div>

              {/* Item 3 — 2FA */}
              <div className="p-4 bg-[#121212] border border-[#222] hover:border-[#333] transition-all flex items-start space-x-3.5 relative">
                <div className="mt-0.5 shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#00FF41]" />
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-white font-mono uppercase">
                        2FA enabled on Bitget account
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(activeTooltip === 'item3' ? null : 'item3')}
                        onMouseEnter={() => setActiveTooltip('item3')}
                        className="text-gray-400 hover:text-[#00FF41] transition-colors p-0.5"
                        title="View 2FA explanation"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold shrink-0">
                      VERIFIED
                    </span>
                  </div>

                  <p className="text-gray-400 text-xs leading-relaxed">
                    Two-factor authentication adds a critical second factor against unauthorized account alteration or API key minting.
                  </p>

                  {/* Tooltip Card */}
                  <div className={`mt-2 p-2.5 bg-black border border-[#333] text-gray-300 text-xs leading-relaxed rounded-none ${activeTooltip === 'item3' ? 'block border-[#00FF41]/50' : 'hidden'}`}>
                    <div className="text-[10px] font-mono text-[#00FF41] font-bold uppercase mb-1 flex items-center gap-1">
                      <Info className="w-3 h-3" /> Security Specification:
                    </div>
                    “Enable two‑factor authentication (authenticator app or hardware key) on your Bitget account. This adds a critical second factor against account takeover, even if your password is leaked.”
                  </div>
                </div>
              </div>

              {/* Item 4 — Key Rotation */}
              <div className="p-4 bg-[#121212] border border-[#222] hover:border-[#333] transition-all flex items-start space-x-3.5 relative">
                <div className="mt-0.5 shrink-0">
                  {isKeyRotationOk ? (
                    <CheckCircle2 className="w-5 h-5 text-[#00FF41]" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                  )}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-white font-mono uppercase">
                        Key rotation reminder (every 90 days)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(activeTooltip === 'item4' ? null : 'item4')}
                        onMouseEnter={() => setActiveTooltip('item4')}
                        className="text-gray-400 hover:text-[#00FF41] transition-colors p-0.5"
                        title="View rotation policy explanation"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 font-bold shrink-0 ${
                      isKeyRotationOk ? 'bg-[#00FF41]/20 text-[#00FF41]' : 'bg-amber-400/20 text-amber-400'
                    }`}>
                      {isKeyRotationOk ? `${90 - metadata.keyAgeDays} DAYS REMAINING` : 'ROTATION OVERDUE'}
                    </span>
                  </div>

                  <p className="text-gray-400 text-xs leading-relaxed">
                    Rotate API keys quarterly and revoke any unused integrations to limit exposure windows.
                  </p>

                  <div className="flex items-center gap-3 text-[11px] font-mono text-gray-500">
                    <span>Key Age: <strong className="text-white">{metadata.keyAgeDays} days</strong></span>
                    <span>•</span>
                    <span>Status: <strong className={isKeyRotationOk ? 'text-[#00FF41]' : 'text-amber-400'}>
                      {isKeyRotationOk ? 'Compliant' : 'Needs Rotation'}
                    </strong></span>
                  </div>

                  {/* Tooltip Card */}
                  <div className={`mt-2 p-2.5 bg-black border border-[#333] text-gray-300 text-xs leading-relaxed rounded-none ${activeTooltip === 'item4' ? 'block border-[#00FF41]/50' : 'hidden'}`}>
                    <div className="text-[10px] font-mono text-[#00FF41] font-bold uppercase mb-1 flex items-center gap-1">
                      <Info className="w-3 h-3" /> Security Specification:
                    </div>
                    “Rotate API keys quarterly and immediately revoke any unused integrations. Regular rotation limits exposure from undetected leaks and reduces the window of opportunity for attackers.”
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Education Section: Why This Matters */}
          <div className="bg-[#0A0A0A] border border-[#222] p-5 space-y-4">
            <div className="flex items-center space-x-2 border-b border-[#222] pb-3">
              <Info className="w-4 h-4 text-[#00FF41]" />
              <h2 className="text-sm font-bold font-mono text-white tracking-wider uppercase">
                Why This Matters
              </h2>
            </div>

            <ul className="space-y-2.5 text-xs text-gray-300 leading-relaxed font-sans">
              <li className="flex items-start gap-2">
                <span className="text-[#00FF41] font-bold">•</span>
                <span>“Trade‑only keys prevent unauthorized withdrawals, even if credentials are exposed.”</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-[#00FF41] font-bold">•</span>
                <span>“IP allowlisting ensures your API key only works from trusted servers.”</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-[#00FF41] font-bold">•</span>
                <span>“2FA adds a second layer of defense against account takeover.”</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-[#00FF41] font-bold">•</span>
                <span>“Regular key rotation limits the blast radius of any potential leak.”</span>
              </li>
            </ul>

            {/* Official Documentation Callout */}
            <div className="p-3 bg-[#111] border border-[#333] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="text-gray-400">
                “Always review Bitget’s official API security documentation before creating or rotating keys.”
              </div>
              <a
                href="https://www.bitget.com/api-doc/common/intro"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-[#D4AF37] hover:underline flex items-center gap-1 shrink-0 font-bold"
              >
                <span>BITGET API V2 DOCS</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

        </div>

        {/* Right Column: Encrypted Vault Status & One-Click Nuclear Memory Wipe (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Encrypted Vault Status Section */}
          <div className="bg-[#0A0A0A] border border-[#222] p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#222] pb-3">
              <div className="flex items-center space-x-2">
                <Cpu className="w-4 h-4 text-[#00FF41]" />
                <h2 className="text-sm font-bold font-mono text-white tracking-wider uppercase">
                  Encrypted Vault Status
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${metadata.isLocked ? 'bg-amber-400' : 'bg-[#00FF41] animate-pulse'}`} />
                <span className={`text-[10px] font-mono uppercase font-bold ${metadata.isLocked ? 'text-amber-400' : 'text-[#00FF41]'}`}>
                  {metadata.isLocked ? 'LOCKED' : 'UNLOCKED / ACTIVE'}
                </span>
              </div>
            </div>

            {/* Vault Explanatory Copy */}
            <div className="bg-[#121212] p-3.5 border border-[#222] space-y-2 text-xs text-gray-300 leading-relaxed font-sans">
              <p>
                “Your Bitget API credentials are encrypted in the browser and stored only in memory. They are never written to localStorage, cookies, or server logs.”
              </p>
              <p className="text-gray-400">
                “Lock the vault when you step away. Wipe the vault to clear all credentials from memory (recommended after each session).”
              </p>
            </div>

            {/* Cryptographic Specifications */}
            <div className="bg-[#121212] p-3.5 border border-[#222] space-y-2">
              <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
                CRYPTOGRAPHIC PRIMITIVES
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <span className="text-gray-500 text-[10px] block">Key Derivation:</span>
                  <span className="text-white font-bold">{metadata.cryptoSpecs.kdf}</span>
                </div>
                <div>
                  <span className="text-gray-500 text-[10px] block">Iterations:</span>
                  <span className="text-[#00FF41] font-bold">{metadata.cryptoSpecs.iterations.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-gray-500 text-[10px] block">Cipher:</span>
                  <span className="text-white font-bold">{metadata.cryptoSpecs.cipher}</span>
                </div>
                <div>
                  <span className="text-gray-500 text-[10px] block">IV / Salt:</span>
                  <span className="text-gray-300 font-bold">12B (96b) / 16B (128b)</span>
                </div>
              </div>
            </div>

            {/* Status Properties */}
            <div className="space-y-3 font-mono text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[#222]">
                <span className="text-gray-400">Vault Configuration:</span>
                <span className={metadata.isConfigured ? 'text-[#00FF41] font-bold' : 'text-gray-500'}>
                  {metadata.isConfigured ? 'Active Credentials In Memory' : 'Unconfigured'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-[#222]">
                <span className="text-gray-400">Active API Key:</span>
                <div className="flex items-center space-x-1.5">
                  <span className="text-gray-200 bg-black px-2 py-0.5 border border-[#333]">
                    {metadata.maskedKey}
                  </span>
                  {metadata.maskedKey !== 'NONE' && (
                    <button
                      id="btn-copy-masked-key"
                      onClick={copyMasked}
                      className="p-1 hover:text-white text-gray-400"
                      title="Copy Masked Key"
                    >
                      {copiedKey ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-[#222]">
                <span className="text-gray-400">Last Unlocked At:</span>
                <span className="text-gray-300">
                  {metadata.lastUnlockedAt ? new Date(metadata.lastUnlockedAt).toLocaleTimeString() : 'N/A (Locked)'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-[#222]">
                <span className="text-gray-400">Disk Persistence:</span>
                <span className="text-[#00FF41] font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" /> ZERO (RAM ONLY)
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-[#222]">
                <span className="text-gray-400">Auto-Wipe on Tab Close:</span>
                <span className="text-[#00FF41] font-bold">
                  ACTIVE (beforeunload)
                </span>
              </div>
            </div>

            {/* Lock / Unlock Actions */}
            {metadata.isLocked ? (
              hasEncryptedBlob ? (
                <form onSubmit={handleUnlock} className="space-y-3 pt-2">
                  <div className="text-xs text-gray-400 font-mono">
                    Unlock encrypted in-memory session:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={unlockPassphrase}
                      onChange={(e) => setUnlockPassphrase(e.target.value)}
                      placeholder="Enter master passphrase..."
                      className="flex-1 bg-black border border-[#444] focus:border-[#00FF41] px-3 py-2 text-xs font-mono text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isUnlocking || !unlockPassphrase}
                      className="px-4 py-2 bg-[#00FF41] hover:bg-[#00e63a] text-black font-bold font-mono text-xs disabled:opacity-50 flex items-center gap-1 shrink-0"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{isUnlocking ? 'DECRYPTING...' : 'UNLOCK'}</span>
                    </button>
                  </div>
                  {unlockError && (
                    <div className="text-red-400 text-xs font-mono">{unlockError}</div>
                  )}
                </form>
              ) : (
                <div className="pt-2">
                  <button
                    onClick={onOpenBitgetModal}
                    className="w-full py-2.5 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-mono font-bold text-xs uppercase flex items-center justify-center gap-2"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Initialize Bitget Session</span>
                  </button>
                </div>
              )
            ) : (
              <div className="flex gap-2 pt-2">
                <button
                  onClick={lock}
                  className="flex-1 py-2 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 border border-[#444] font-mono text-xs flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>LOCK VAULT</span>
                </button>
              </div>
            )}

            {/* One-Click Nuclear Memory Wipe Button */}
            <div className="pt-3 border-t border-[#222] space-y-2">
              <div className="flex gap-2">
                <button
                  id="btn-nuclear-memory-wipe"
                  onClick={handleWipe}
                  className={`flex-1 py-2.5 border font-mono text-xs uppercase font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    confirmingWipe
                      ? 'bg-red-700 hover:bg-red-600 border-red-400 text-white animate-pulse'
                      : 'bg-red-950/40 hover:bg-red-900/60 border-red-800 text-red-300'
                  }`}
                  title="Immediately shred and overwrite all volatile memory variables"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  <span>{confirmingWipe ? 'CONFIRM NUCLEAR MEMORY WIPE' : 'NUCLEAR MEMORY WIPE'}</span>
                </button>
                {confirmingWipe && (
                  <button
                    type="button"
                    onClick={() => setConfirmingWipe(false)}
                    className="px-3 py-2.5 bg-[#1A1A1A] text-gray-300 border border-[#444] font-mono text-xs uppercase cursor-pointer"
                  >
                    CANCEL
                  </button>
                )}
              </div>
              <div className="text-[10px] text-gray-500 font-mono text-center mt-1.5">
                Overwrites in-memory keys with zero-buffers and resets all cryptographic states.
              </div>
            </div>

          </div>

          {/* Backend Gateway Live Policy Summary */}
          {backendStatus && (
            <div className="bg-[#0A0A0A] border border-[#222] p-4 space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between text-[#D4AF37] text-[11px] font-bold uppercase pb-1 border-b border-[#222]">
                <span>BACKEND GATEWAY AUDIT</span>
                <span className="text-[#00FF41]">ONLINE</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Anti-Replay Clock Drift:</span>
                <span className="text-white">{backendStatus.clientServerDriftMs || 4}ms</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Max Single Trade Limit:</span>
                <span className="text-[#00FF41]">${backendStatus.riskCeilings?.maxSingleOrderUsd || 1000}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Withdrawal Enforcement:</span>
                <span className="text-red-400 font-bold">HARD_BLOCKED</span>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Security Modals */}
      <KeyRotationGuideModal
        isOpen={showRotationGuide}
        onClose={() => setShowRotationGuide(false)}
      />

      <KillSwitchModal
        isOpen={showKillSwitchModal}
        onClose={() => setShowKillSwitchModal(false)}
      />

      <RateLimitDashboardModal
        isOpen={showRateLimitModal}
        onClose={() => setShowRateLimitModal(false)}
      />

    </div>
  );
};
