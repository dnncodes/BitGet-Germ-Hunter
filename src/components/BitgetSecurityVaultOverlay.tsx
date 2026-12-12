import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Unlock, 
  Trash2, 
  RefreshCw, 
  Cpu, 
  Check, 
  AlertTriangle, 
  X, 
  Key, 
  Eye, 
  EyeOff, 
  Terminal, 
  Zap, 
  CheckCircle2, 
  Layers,
  HardDrive
} from 'lucide-react';
import { webCryptoVault, VaultState } from '../utils/webCryptoVault';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';

interface BitgetSecurityVaultOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenKeyModal?: () => void;
}

export const BitgetSecurityVaultOverlay: React.FC<BitgetSecurityVaultOverlayProps> = ({
  isOpen,
  onClose,
  onOpenKeyModal
}) => {
  const [vaultState, setVaultState] = useState<VaultState>(webCryptoVault.getVaultState());
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [activeTab, setActiveTab] = useState<'status' | 'audit' | 'architecture'>('status');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = webCryptoVault.subscribe(() => {
      setVaultState(webCryptoVault.getVaultState());
    });
    setVaultState(webCryptoVault.getVaultState());
    return () => unsubscribe();
  }, []);

  if (!isOpen) return null;

  const handlePurgeAll = () => {
    haptic.playTerminalBlip('fail');
    webCryptoVault.purgeAllVolatileCredentials('User Executed Manual Vault Shred');
    bitgetService.disconnectRealAccount();
    setConfirmPurge(false);
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(label);
    haptic.playTerminalBlip('click');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="bg-[#0A0A0A] border border-[#00FF41]/40 w-full max-w-3xl shadow-[0_0_50px_rgba(0,255,65,0.15)] flex flex-col max-h-[92vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#222] flex items-center justify-between bg-gradient-to-r from-[#0F0F0F] via-[#141414] to-[#0F0F0F]">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded bg-[#00FF41]/10 border border-[#00FF41]/50 flex items-center justify-center text-[#00FF41] shadow-[0_0_15px_rgba(0,255,65,0.2)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-mono">
                  Web Crypto Zero-Persistence Security Vault
                </h2>
                <span className="px-2 py-0.5 bg-[#00FF41]/10 border border-[#00FF41]/40 text-[#00FF41] text-[9px] font-mono font-bold tracking-widest">
                  HARDWARE-SEALED
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-mono mt-0.5">
                Client-side AES-GCM 256-bit memory vault. Plaintext credentials are NEVER written to disk or localStorage.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#1F1F1F] rounded transition-colors cursor-pointer"
            aria-label="Close Security Vault"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Navigation */}
        <div className="flex border-b border-[#222] bg-[#0E0E0E] px-4 font-mono text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`px-4 py-2.5 border-b-2 flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'status'
                ? 'border-[#00FF41] text-[#00FF41] font-bold bg-[#141414]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Vault Status & Telemetry</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('architecture')}
            className={`px-4 py-2.5 border-b-2 flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'architecture'
                ? 'border-[#00FF41] text-[#00FF41] font-bold bg-[#141414]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Zero-Persistence Guarantee</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2.5 border-b-2 flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'audit'
                ? 'border-[#00FF41] text-[#00FF41] font-bold bg-[#141414]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Cryptographic Audit Trail</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 font-mono text-xs flex-1">
          
          {/* TAB 1: Status & Telemetry */}
          {activeTab === 'status' && (
            <div className="space-y-4">
              
              {/* Vault State Hero Banner */}
              <div className="p-4 bg-black border border-[#222] rounded-none flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Active Session State</span>
                  <div className="flex items-center space-x-2">
                    {vaultState.hasEncryptedSession && !vaultState.isLocked ? (
                      <>
                        <div className="w-2.5 h-2.5 rounded-full bg-[#00FF41] animate-pulse" />
                        <span className="text-sm font-bold text-[#00FF41]">ACTIVE IN-MEMORY ENCRYPTED VAULT</span>
                      </>
                    ) : (
                      <>
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        <span className="text-sm font-bold text-amber-400">VAULT IDLE / SANDBOX MODE</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Active Key: <strong className="text-white">{vaultState.maskedKey}</strong>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {onOpenKeyModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenKeyModal();
                      }}
                      className="px-3 py-2 bg-[#1C1C1C] hover:bg-[#282828] text-[#D4AF37] border border-[#D4AF37]/50 font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                    >
                      <Key className="w-3.5 h-3.5" />
                      <span>{vaultState.hasEncryptedSession ? 'RE-CONFIGURE KEYS' : 'LOAD KEYS INTO VAULT'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmPurge(true)}
                    className="px-3 py-2 bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-800/60 font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>EMERGENCY MEMORY SHRED</span>
                  </button>
                </div>
              </div>

              {/* Confirm Purge Banner */}
              {confirmPurge && (
                <div className="p-3.5 bg-red-950/60 border border-red-500 text-red-200 text-xs space-y-2 animate-in fade-in">
                  <div className="flex items-center space-x-2 font-bold text-red-400">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Confirm Instant Memory Shred & Session Wipe?</span>
                  </div>
                  <p className="text-[11px] text-gray-300 font-sans">
                    This will immediately destroy all AES keys in RAM, purge browser sessionStorage, zero out memory buffers, and disconnect the live Bitget trading session.
                  </p>
                  <div className="flex items-center space-x-3 pt-1">
                    <button
                      type="button"
                      onClick={handlePurgeAll}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase cursor-pointer"
                    >
                      Yes, Shred All In-Memory Credentials
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPurge(false)}
                      className="px-3 py-1.5 bg-[#1C1C1C] hover:bg-[#282828] text-gray-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Cryptographic Parameters Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                
                <div className="p-3.5 bg-black border border-[#222] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 uppercase font-bold">Cipher Engine</span>
                    <span className="text-[10px] text-[#00FF41]">Web Crypto Native</span>
                  </div>
                  <div className="text-xs font-bold text-white">
                    {vaultState.cipherAlgorithm}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    Authenticated symmetric encryption with 128-bit integrity authentication tags.
                  </div>
                </div>

                <div className="p-3.5 bg-black border border-[#222] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 uppercase font-bold">Key Derivation (KDF)</span>
                    <span className="text-[10px] text-[#00FF41]">PBKDF2-HMAC-SHA256</span>
                  </div>
                  <div className="text-xs font-bold text-white">
                    100,000 Iterations + 128-bit Cryptographic Salt
                  </div>
                  <div className="text-[10px] text-gray-500">
                    Defends against GPU-accelerated dictionary and rainbow table attacks.
                  </div>
                </div>

                <div className="p-3.5 bg-black border border-[#222] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 uppercase font-bold">Initialization Vector (IV)</span>
                    <button 
                      type="button"
                      onClick={() => copyToClipboard(vaultState.ivHex, 'iv')}
                      className="text-[10px] text-gray-400 hover:text-white"
                    >
                      {copiedKey === 'iv' ? 'COPIED' : 'COPY'}
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-[#00FF41] truncate">
                    0x{vaultState.ivHex}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    96-bit unique non-repeating cryptographic vector per cipher session.
                  </div>
                </div>

                <div className="p-3.5 bg-black border border-[#222] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 uppercase font-bold">Cryptographic Salt</span>
                    <button 
                      type="button"
                      onClick={() => copyToClipboard(vaultState.saltHex, 'salt')}
                      className="text-[10px] text-gray-400 hover:text-white"
                    >
                      {copiedKey === 'salt' ? 'COPIED' : 'COPY'}
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-[#D4AF37] truncate">
                    0x{vaultState.saltHex}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    16-byte hardware-generated random entropy source.
                  </div>
                </div>

              </div>

              {/* Zero-Persistence Guarantee Summary Card */}
              <div className="p-4 bg-[#0D150D] border border-[#00FF41]/30 space-y-2">
                <div className="flex items-center space-x-2 text-[#00FF41] font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Zero-Persistence Policy Active & Enforced</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px] text-gray-300 pt-1">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[#00FF41]">✓</span>
                    <span>No Plaintext in localStorage</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[#00FF41]">✓</span>
                    <span>Auto-Wipe on Tab Close</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[#00FF41]">✓</span>
                    <span>Zero-Withdrawal Hard Lock</span>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: Zero-Persistence Guarantee & Architecture */}
          {activeTab === 'architecture' && (
            <div className="space-y-4">
              
              <div className="p-4 bg-black border border-[#222] space-y-3">
                <h4 className="text-xs font-bold text-[#00FF41] uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>How Zero-Persistence Protects Your Bitget API Credentials</span>
                </h4>
                
                <div className="space-y-3 text-gray-300 text-[11px] font-sans leading-relaxed">
                  <div className="p-3 bg-[#0F0F0F] border border-[#1A1A1A] space-y-1">
                    <strong className="text-white font-mono text-xs flex items-center gap-1.5">
                      <span className="text-[#00FF41]">1.</span> Volatile In-Memory Execution
                    </strong>
                    <p className="text-gray-400">
                      When you input your Bitget API Key, Secret Key, and Passphrase, they are ingested strictly into transient JavaScript volatile memory variables. They are never written to permanent disk storage or persistent browser caches.
                    </p>
                  </div>

                  <div className="p-3 bg-[#0F0F0F] border border-[#1A1A1A] space-y-1">
                    <strong className="text-white font-mono text-xs flex items-center gap-1.5">
                      <span className="text-[#00FF41]">2.</span> Hardware-Accelerated AES-GCM 256 Sealed Vault
                    </strong>
                    <p className="text-gray-400">
                      Any temporary intra-session staging utilizes the browser's native <code className="text-[#00FF41] font-mono">window.crypto.subtle</code> API. Keys are derived through 100,000 PBKDF2 iterations, preventing brute-force reconstruction even if physical device memory is inspected.
                    </p>
                  </div>

                  <div className="p-3 bg-[#0F0F0F] border border-[#1A1A1A] space-y-1">
                    <strong className="text-white font-mono text-xs flex items-center gap-1.5">
                      <span className="text-[#00FF41]">3.</span> Automatic Session Termination Destruction
                    </strong>
                    <p className="text-gray-400">
                      Active listeners on <code className="text-[#D4AF37] font-mono">beforeunload</code>, <code className="text-[#D4AF37] font-mono">unload</code>, and <code className="text-[#D4AF37] font-mono">pagehide</code> lifecycle events immediately wipe all CryptoKey buffers and shred in-memory state the instant you close the browser tab or navigate away.
                    </p>
                  </div>

                  <div className="p-3 bg-[#0F0F0F] border border-[#1A1A1A] space-y-1">
                    <strong className="text-white font-mono text-xs flex items-center gap-1.5">
                      <span className="text-[#00FF41]">4.</span> Strict Read + Spot Trade Permissions Only
                    </strong>
                    <p className="text-gray-400">
                      The gateway backend proxy enforces a strict whitelist of Read and Spot Order placement endpoints. All withdrawal, asset transfer, and sub-account routing endpoints are structurally forbidden at the code level.
                    </p>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* TAB 3: Cryptographic Audit Trail */}
          {activeTab === 'audit' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-gray-400 uppercase font-bold">
                  Immutable Session Security Events ({vaultState.auditTrail.length})
                </span>
                <span className="text-[10px] text-[#00FF41]">RAM-Only Audit Log</span>
              </div>

              <div className="bg-black border border-[#222] p-3 space-y-2 max-h-80 overflow-y-auto">
                {vaultState.auditTrail.length === 0 ? (
                  <div className="text-center py-6 text-gray-500">
                    No security events recorded in this session yet.
                  </div>
                ) : (
                  vaultState.auditTrail.map((entry, idx) => (
                    <div key={idx} className="flex items-start justify-between text-[10px] border-b border-[#1A1A1A] pb-1.5 last:border-0 last:pb-0 font-mono">
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className={`px-1.5 py-0.2 text-[9px] font-bold ${
                            entry.status === 'ENCRYPTED' ? 'bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/40' :
                            entry.status === 'PURGED' ? 'bg-red-500/10 text-red-400 border border-red-500/40' :
                            'bg-blue-500/10 text-blue-400 border border-blue-500/40'
                          }`}>
                            {entry.status}
                          </span>
                          <span className="text-gray-300">{entry.action}</span>
                        </div>
                      </div>
                      <span className="text-gray-500 shrink-0 ml-2">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-[#222] bg-[#0E0E0E] flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center space-x-2 text-gray-400 text-[10px]">
            <HardDrive className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Zero Disk Footprint • Web Crypto API Standard • RAM-Isolated</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1A1A1A] hover:bg-[#252525] text-white border border-[#333] font-bold text-xs uppercase transition-colors cursor-pointer"
          >
            Close Vault
          </button>
        </div>
      </div>
    </div>
  );
};
