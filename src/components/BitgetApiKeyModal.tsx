import React, { useState, useEffect } from 'react';
import { 
  Key, 
  ShieldCheck, 
  Lock, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  ExternalLink, 
  Copy, 
  Check, 
  Zap, 
  Coins, 
  X, 
  ArrowRight,
  Info,
  HelpCircle,
  Activity,
  Fingerprint,
  ScanFace,
  KeyRound,
  ShieldAlert,
  Sliders
} from 'lucide-react';
import { bitgetService, fetchBitgetBalance, runDiagnosticHandshake } from '../utils/bitgetService';
import { BitgetAccountBalance, BitgetCredentials } from '../types/bitget';
import { PasteButton } from './PasteButton';
import { securityGateway, SecurityGatewayStatus } from '../utils/securityGatewayService';
import { SecurityAuthGuardModal } from './SecurityAuthGuardModal';
import { haptic } from '../utils/hapticFeedback';

interface BitgetApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToBitget?: () => void;
}

export const BitgetApiKeyModal: React.FC<BitgetApiKeyModalProps> = ({
  isOpen,
  onClose,
  onNavigateToBitget
}) => {
  const [activeTab, setActiveTab] = useState<'connect' | 'security' | 'diagnostic' | 'balances' | 'guide'>('connect');
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showAuthGuardModal, setShowAuthGuardModal] = useState(false);
  const [pendingConnectAction, setPendingConnectAction] = useState<boolean>(false);
  const [secStatus, setSecStatus] = useState<SecurityGatewayStatus>(securityGateway.getStatus());

  const [isLoading, setIsLoading] = useState(false);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [isEditingPin, setIsEditingPin] = useState(false);
  const [newMasterPin, setNewMasterPin] = useState('');
  const [pinSavedNotice, setPinSavedNotice] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    hint?: string;
    category?: string;
  } | null>(null);

  const [diagnosticResult, setDiagnosticResult] = useState<{
    success: boolean;
    overallStatus: string;
    error: string | null;
    remediation: string;
    stages: Array<{ stage: string; passed: boolean; latencyMs: number; details: string }>;
    diagnosticSummary: {
      readPermission: boolean;
      tradePermission: boolean;
      zeroWithdrawalGuaranteed: boolean;
      clockDriftMs: number;
      totalLatencyMs: number;
    };
  } | null>(null);

  const [credentials, setCredentials] = useState<BitgetCredentials>(bitgetService.getCredentials());
  const [balances, setBalances] = useState<BitgetAccountBalance[]>(bitgetService.getBalances());
  const [totalEquity, setTotalEquity] = useState<number>(bitgetService.getTotalEquityUsd());
  const [availableUsdt, setAvailableUsdt] = useState<number>(bitgetService.getAvailableUsdt());
  const [isRealAccount, setIsRealAccount] = useState<boolean>(bitgetService.getIsRealAccountActive());

  // Sync with bitgetService updates
  useEffect(() => {
    const unsub = bitgetService.subscribe(() => {
      setCredentials(bitgetService.getCredentials());
      setBalances(bitgetService.getBalances());
      setTotalEquity(bitgetService.getTotalEquityUsd());
      setAvailableUsdt(bitgetService.getAvailableUsdt());
      setIsRealAccount(bitgetService.getIsRealAccountActive());
    });
    const unsubSec = securityGateway.subscribe(setSecStatus);
    return () => {
      unsub();
      unsubSec();
    };
  }, []);

  // Pre-fill existing API key if available
  useEffect(() => {
    if (isOpen) {
      const creds = bitgetService.getCredentials();
      if (creds.apiKey) {
        setApiKey(creds.apiKey);
      }
      setStatusMessage(null);
      handleRefreshBalances();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const cleanInput = (s: string) => s.replace(/^["'`]|["'`]$/g, '').replace(/[\u200B-\u200D\uFEFF\u00A0\r\n\t]/g, '').trim();
  const cleanKeyOnly = (s: string) => s.replace(/^["'`]|["'`]$/g, '').replace(/[\u200B-\u200D\uFEFF\u00A0\s\r\n\t]/g, '').trim();

  const handleTestAndConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanApiKey = cleanKeyOnly(apiKey);
    const cleanSecretKey = cleanKeyOnly(secretKey);
    const cleanPassphrase = cleanInput(passphrase);

    if (!cleanApiKey || !cleanSecretKey || !cleanPassphrase) {
      setStatusMessage({
        type: 'error',
        text: 'All fields (API Key, Secret Key, and Passphrase) are required to connect to Bitget.',
        hint: 'Please ensure you copy and paste your API Key, Secret Key, and custom API Passphrase from Bitget.'
      });
      return;
    }

    // High security check: If Biometric or 2FA is armed and session is not unlocked, trigger auth guard
    if ((secStatus.isBiometricEnrolled || secStatus.is2FAEnabled) && !secStatus.isSessionUnlocked) {
      setPendingConnectAction(true);
      setShowAuthGuardModal(true);
      return;
    }

    setIsLoading(true);
    setStatusMessage(null);
    haptic.playTerminalBlip('click');

    try {
      // 1. Run Pre-flight Diagnostic Handshake
      const diag = await bitgetService.runDiagnosticHandshake({
        apiKey: cleanApiKey,
        secretKey: cleanSecretKey,
        passphrase: cleanPassphrase
      });
      setDiagnosticResult(diag);

      // 2. Perform credential verification and connect
      const res = await bitgetService.verifyAndConnectRealAccount({
        apiKey: cleanApiKey,
        secretKey: cleanSecretKey,
        passphrase: cleanPassphrase
      });

      if (res.success) {
        // 3. Immediately invoke fetchBitgetBalance to sync live USDT balance in header
        const usdt = await fetchBitgetBalance();
        setAvailableUsdt(usdt);

        setStatusMessage({
          type: 'success',
          text: `Bitget Live API Connected Successfully! Real balance synced: $${usdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT.`
        });
        haptic.playTerminalBlip('success');
      } else {
        setStatusMessage({
          type: 'error',
          text: res.error || 'Bitget API rejected authentication signature.',
          hint: res.hint || 'Ensure your Bitget API key has Read + Spot Trade permissions and your Secret Key / Passphrase match.'
        });
        haptic.playTerminalBlip('error');
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to connect to Bitget verification gateway.'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuthenticatedFromGuard = () => {
    setShowAuthGuardModal(false);
    if (pendingConnectAction) {
      setPendingConnectAction(false);
      handleTestAndConnect();
    }
  };

  const handleRunDiagnosticOnly = async () => {
    setIsRunningDiagnostic(true);
    haptic.playTerminalBlip('click');
    try {
      const cleanApiKey = cleanInput(apiKey);
      const cleanSecretKey = cleanInput(secretKey);
      const cleanPassphrase = cleanInput(passphrase);

      const customCreds = (cleanApiKey && cleanSecretKey && cleanPassphrase)
        ? { apiKey: cleanApiKey, secretKey: cleanSecretKey, passphrase: cleanPassphrase }
        : undefined;

      const diag = await runDiagnosticHandshake(customCreds);
      setDiagnosticResult(diag);

      if (diag.success) {
        haptic.playTerminalBlip('success');
      } else {
        haptic.playTerminalBlip('error');
      }
    } catch (e) {
      console.warn('Diagnostic execution error:', e);
    } finally {
      setIsRunningDiagnostic(false);
    }
  };

  const handleRefreshBalances = async () => {
    setIsRefreshing(true);
    try {
      // Diagnostic check followed by balance fetch
      const usdt = await fetchBitgetBalance();
      setAvailableUsdt(usdt);
      const res = await bitgetService.refreshLiveBalances();
      setBalances(res.balances);
      setTotalEquity(res.totalEquityUsd);
    } catch (e) {
      console.warn(e);
    } finally {
      setTimeout(() => setIsRefreshing(false), 350);
    }
  };

  const handleDisconnect = async () => {
    if (!confirmDisconnect) {
      setConfirmDisconnect(true);
      return;
    }
    setConfirmDisconnect(false);
    haptic.playTerminalBlip('click');
    await bitgetService.disconnectRealAccount();
    setApiKey('');
    setSecretKey('');
    setPassphrase('');
    setDiagnosticResult(null);
    setStatusMessage({
      type: 'info',
      text: 'Live Bitget account disconnected. Sandbox simulation mode restored.'
    });
  };

  const handleSwitchToDemo = () => {
    haptic.playTerminalBlip('click');
    bitgetService.switchToDemoMode();
    setStatusMessage({
      type: 'info',
      text: 'Switched to Demo Sandbox Simulation ($16,700 USDT virtual balance).'
    });
  };

  const handleCopyMaskedKey = () => {
    if (credentials.maskedKey) {
      navigator.clipboard.writeText(credentials.maskedKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div 
        id="bitget-api-key-modal"
        className="relative w-full max-w-2xl bg-[#0F0F0F] border border-[#333] shadow-2xl text-white font-mono text-xs overflow-hidden my-auto"
      >
        {/* Header Bar */}
        <div className="bg-[#141414] border-b border-[#262626] px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className={`p-2 border ${
              isRealAccount 
                ? 'bg-[#00FF41]/10 border-[#00FF41]/40 text-[#00FF41]' 
                : 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-[#D4AF37]'
            }`}>
              <Key className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-sans">
                  Bitget Auth Gateway & Real Balance Suite
                </h2>
                <span className={`text-[9px] px-2 py-0.5 border font-bold uppercase ${
                  isRealAccount 
                    ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/40 animate-pulse' 
                    : 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40'
                }`}>
                  {isRealAccount ? 'LIVE REAL ACCOUNT' : 'DEMO SANDBOX'}
                </span>
              </div>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Encrypted Auth Gateway • Zero-Withdrawal Hardening • Read-Only Handshake First
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] transition-colors cursor-pointer"
            title="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Balance Summary Highlight Card */}
        <div className="bg-black border-b border-[#222] p-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider flex items-center gap-1">
                  <span>Total Net Balance:</span>
                </div>
                <div className={`text-xl font-bold font-sans mt-0.5 ${isRealAccount ? 'text-[#00FF41]' : 'text-[#D4AF37]'}`}>
                  ${totalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-xs font-mono font-normal text-gray-400 ml-1">USDT</span>
                </div>
              </div>

              <div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider">
                  Spot Available USDT:
                </div>
                <div className="text-xl font-bold font-sans text-white mt-0.5">
                  ${availableUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-xs font-mono font-normal text-gray-400 ml-1">USDT</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleRefreshBalances}
                disabled={isRefreshing}
                className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 hover:text-white border border-[#333] hover:border-[#00FF41] text-[10px] font-bold flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
                title="Sync real-time balances directly from Bitget"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-[#00FF41]' : 'text-gray-400'}`} />
                <span>{isRefreshing ? 'Syncing...' : 'Refresh Balance'}</span>
              </button>

              {onNavigateToBitget && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToBitget();
                  }}
                  className="px-3 py-1.5 bg-[#00FF41]/10 hover:bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[10px] font-bold flex items-center space-x-1 transition-all cursor-pointer"
                >
                  <span>Trade Terminal</span>
                  <ArrowRight className="w-3 h-3 ml-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Modal Sub-Tabs */}
        <div className="flex border-b border-[#262626] bg-[#121212] px-4 sm:px-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setActiveTab('connect');
            }}
            className={`py-2.5 px-3 border-b-2 text-xs font-bold transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'connect'
                ? 'border-[#00FF41] text-[#00FF41] bg-[#171717]'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>Auth Gateway</span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setActiveTab('security');
            }}
            className={`py-2.5 px-3 border-b-2 text-xs font-bold transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'security'
                ? 'border-[#00FF41] text-[#00FF41] bg-[#171717]'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Biometrics & 2FA</span>
            {(secStatus.isBiometricEnrolled || secStatus.is2FAEnabled) && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF41] inline-block ml-1 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setActiveTab('diagnostic');
              if (!diagnosticResult) {
                handleRunDiagnosticOnly();
              }
            }}
            className={`py-2.5 px-3 border-b-2 text-xs font-bold transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'diagnostic'
                ? 'border-[#00FF41] text-[#00FF41] bg-[#171717]'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>Diagnostic Handshake</span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setActiveTab('balances');
            }}
            className={`py-2.5 px-3 border-b-2 text-xs font-bold transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'balances'
                ? 'border-[#00FF41] text-[#00FF41] bg-[#171717]'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Spot Assets ({balances.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptic.playTerminalBlip('click');
              setActiveTab('guide');
            }}
            className={`py-2.5 px-3 border-b-2 text-xs font-bold transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'guide'
                ? 'border-[#00FF41] text-[#00FF41] bg-[#171717]'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Security Guide</span>
          </button>
        </div>

        {/* Tab 1: Connect & API Keys */}
        {activeTab === 'connect' && (
          <div className="p-4 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto">
            
            {/* Security Hardening Status Banner */}
            <div className="bg-[#111] border border-[#262626] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
                <span className="text-gray-300 font-bold">Security Armor:</span>
                <span className="text-[10px] px-2 py-0.5 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 font-mono">
                  {secStatus.isBiometricEnrolled ? 'BIOMETRIC ARMED ✓' : 'BIOMETRIC READY'}
                </span>
                <span className="text-[10px] px-2 py-0.5 bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 font-mono">
                  {secStatus.is2FAEnabled ? '2FA ARMED ✓' : '2FA OPTIONAL'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptic.playTerminalBlip('click');
                  setActiveTab('security');
                }}
                className="text-[10px] text-[#00FF41] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Configure Protection</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            </div>

            {/* Status Feedback Toast */}
            {statusMessage && (
              <div className={`p-3 border text-xs flex items-start space-x-2.5 ${
                statusMessage.type === 'success' 
                  ? 'bg-[#00FF41]/10 border-[#00FF41]/40 text-[#00FF41]'
                  : statusMessage.type === 'error'
                  ? 'bg-red-500/10 border-red-500/40 text-red-400'
                  : 'bg-blue-500/10 border-blue-500/40 text-blue-400'
              }`}>
                {statusMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#00FF41]" />}
                {statusMessage.type === 'error' && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />}
                {statusMessage.type === 'info' && <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />}
                <div className="space-y-1">
                  <div className="font-bold">{statusMessage.text}</div>
                  {statusMessage.hint && (
                    <div className="text-[10px] opacity-90 font-sans">{statusMessage.hint}</div>
                  )}
                </div>
              </div>
            )}

            {/* If currently connected to live real account, show connected status banner */}
            {isRealAccount && credentials.maskedKey && (
              <div className="bg-[#121212] border border-[#00FF41]/30 p-3 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 rounded-full bg-[#00FF41] animate-ping" />
                  <span className="text-gray-300">Active Live Key:</span>
                  <span className="font-bold text-[#00FF41]">{credentials.maskedKey}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handleCopyMaskedKey}
                    className="p-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-400 hover:text-white"
                    title="Copy Key Identifier"
                  >
                    {copiedKey ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className={`px-2 py-1 border text-[10px] font-bold uppercase transition-colors ${
                      confirmDisconnect
                        ? 'bg-red-600 text-white border-red-400 animate-pulse'
                        : 'bg-red-950/40 hover:bg-red-900/60 text-red-400 border-red-500/40'
                    }`}
                  >
                    {confirmDisconnect ? 'Confirm Disconnect' : 'Disconnect Key'}
                  </button>
                  {confirmDisconnect && (
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      className="px-2 py-1 bg-[#1A1A1A] text-gray-300 border border-[#333] text-[10px]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Input Form with Convenient Paste Buttons */}
            <form onSubmit={handleTestAndConnect} className="space-y-3.5">
              
              {/* API Key */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <label className="text-gray-300 font-bold uppercase flex items-center gap-1">
                    <span>1. Bitget API Key (Access-Key):</span>
                  </label>
                  <div className="flex items-center space-x-2 text-[10px]">
                    <PasteButton 
                      onPaste={(pasted) => setApiKey(cleanKeyOnly(pasted))} 
                      label="Paste Key"
                      tooltip="Paste API Key from clipboard"
                    />
                    <span className={apiKey.length === 34 ? "text-[#00FF41] font-bold" : apiKey.length > 0 ? "text-yellow-400" : "text-gray-500"}>
                      {apiKey.length} / 34 chars {apiKey.length === 34 && "✓"}
                    </span>
                    <a
                      href="https://www.bitget.com/account/newapi"
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-[#D4AF37] hover:underline flex items-center gap-1"
                    >
                      <span>Console</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
                <input
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKey(cleanKeyOnly(e.target.value))}
                  placeholder="Paste your 34-character Bitget API Key (e.g. bg_...)"
                  className="w-full bg-black border border-[#333] focus:border-[#00FF41] px-3 py-2 text-xs font-mono text-white outline-none transition-colors"
                  required
                />
              </div>

              {/* Secret Key */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <label className="text-gray-300 font-bold uppercase">
                    2. Secret Key (Secret-Key):
                  </label>
                  <div className="flex items-center space-x-2 text-[10px]">
                    <PasteButton 
                      onPaste={(pasted) => setSecretKey(cleanKeyOnly(pasted))} 
                      label="Paste Secret"
                      tooltip="Paste 64-char Secret Key from clipboard"
                    />
                    <span className={secretKey.length === 64 ? "text-[#00FF41] font-bold text-[10px]" : secretKey.length > 0 ? "text-yellow-400 text-[10px]" : "text-gray-500 text-[10px]"}>
                      {secretKey.length} / 64 chars {secretKey.length === 64 && "✓"}
                    </span>
                  </div>
                </div>
                <div className="relative">
                  <input
                    type={showSecret ? "text" : "password"}
                    value={secretKey}
                    onChange={(e) => setSecretKey(cleanKeyOnly(e.target.value))}
                    placeholder="Paste your 64-character Secret Key"
                    className="w-full bg-black border border-[#333] focus:border-[#00FF41] px-3 py-2 pr-10 text-xs font-mono text-white outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret(!showSecret)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Passphrase */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <label className="text-gray-300 font-bold uppercase">
                    3. API Passphrase (Access-Passphrase):
                  </label>
                  <div className="flex items-center space-x-2 text-[10px]">
                    <PasteButton 
                      onPaste={(pasted) => setPassphrase(cleanInput(pasted))} 
                      label="Paste Passphrase"
                      tooltip="Paste custom API passphrase from clipboard"
                    />
                    <span className="text-[10px] text-gray-400">Custom password from key creation</span>
                  </div>
                </div>
                <div className="relative">
                  <input
                    type={showPassphrase ? "text" : "password"}
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Enter your custom Bitget API passphrase"
                    className="w-full bg-black border border-[#333] focus:border-[#00FF41] px-3 py-2 pr-10 text-xs font-mono text-white outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassphrase(!showPassphrase)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showPassphrase ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Zero-Withdrawal Security Assurance Badge */}
              <div className="bg-[#121212] border border-[#222] p-3 text-[10px] space-y-1 text-gray-300">
                <div className="flex items-center space-x-1.5 text-[#00FF41] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="uppercase">Zero-Withdrawal Hard Lock Enforced</span>
                </div>
                <p className="text-gray-400 font-sans text-[10px] leading-relaxed">
                  Our gateway allows <strong>Read (Assets/Ticker)</strong> and <strong>Spot Trade (Buy/Sell)</strong> ONLY. All withdrawal, loan, subaccount, and fiat endpoints are blocked on server and client layers.
                </p>
              </div>

              {/* Troubleshooting Quick Help Guide */}
              <div className="bg-[#141414] border border-[#2A2A2A] p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#D4AF37] flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Getting "Apikey does not exist" or Connection Error?</span>
                  </span>
                  <a
                    href="https://www.bitget.com/account/newapi"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-[#00FF41] hover:underline flex items-center gap-1 text-[10px]"
                  >
                    <span>Bitget API Console</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
                <div className="space-y-1.5 text-gray-300 font-sans text-[10px] leading-relaxed">
                  <div className="flex items-start gap-1.5">
                    <span className="text-[#00FF41] font-mono font-bold shrink-0">✓</span>
                    <span><strong>1. Key Type:</strong> When creating the key on Bitget, select <strong>"System-generated API Key"</strong> (HMAC). Do <em>not</em> select "Self-created API Key" (RSA).</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-[#00FF41] font-mono font-bold shrink-0">✓</span>
                    <span><strong>2. Passphrase:</strong> Enter the custom <strong>API Passphrase</strong> you chose when creating the key, <em>not</em> your Bitget account login password.</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-[#00FF41] font-mono font-bold shrink-0">✓</span>
                    <span><strong>3. IP Binding:</strong> Leaving the IP address blank on Bitget is 100% normal and allows connections from any IP. If you left it blank, your key is valid for 90 days.</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-[#00FF41] font-mono font-bold shrink-0">✓</span>
                    <span><strong>4. Confirm 2FA:</strong> Ensure you completed the Email and Google Authenticator verification codes on Bitget so the key was actually finalized and saved.</span>
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full sm:flex-1 py-2.5 px-4 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-black" />
                      <span>Running Handshake & Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5 fill-black" />
                      <span>Authenticate & Sync Balance</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleRunDiagnosticOnly}
                  disabled={isRunningDiagnostic}
                  className="w-full sm:w-auto py-2.5 px-4 bg-[#1A1A1A] hover:bg-[#252525] text-cyan-400 border border-cyan-500/30 hover:border-cyan-400 font-bold text-xs uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Activity className={`w-3.5 h-3.5 ${isRunningDiagnostic ? 'animate-spin' : ''}`} />
                  <span>Test Diagnostic</span>
                </button>

                <button
                  type="button"
                  onClick={handleSwitchToDemo}
                  className="w-full sm:w-auto py-2.5 px-4 bg-[#1C1C1C] hover:bg-[#282828] text-gray-300 hover:text-white border border-[#333] font-bold text-xs uppercase transition-all cursor-pointer"
                >
                  Demo Mode
                </button>
              </div>

            </form>

          </div>
        )}

        {/* Tab: Biometrics & 2FA Multi-Factor Gateway */}
        {activeTab === 'security' && (
          <div className="p-4 sm:p-6 space-y-5 max-h-[60vh] overflow-y-auto font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#222] pb-2">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
                <span className="font-bold text-white uppercase text-xs">
                  Biometric & 2FA Asset Protection Gateway
                </span>
              </div>
              <span className="text-[10px] px-2 py-0.5 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 font-bold">
                {secStatus.isSessionUnlocked ? `SESSION UNLOCKED (${secStatus.sessionRemainingSeconds}s)` : 'LOCKED'}
              </span>
            </div>

            {/* 1. Biometric Hardware Authentication (FaceID / TouchID / Passkey) */}
            <div className="p-4 bg-[#141414] border border-[#2E2E2E] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-[#00FF41]/10 border border-[#00FF41]/40 text-[#00FF41]">
                    <Fingerprint className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-xs">
                      WebAuthn Biometric Authentication
                    </div>
                    <div className="text-[10px] text-gray-400 font-sans">
                      Enforce Face ID, Touch ID, or Windows Hello before revealing keys or executing live orders.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await securityGateway.verifyBiometrics();
                    if (res.success) {
                      haptic.playTerminalBlip('success');
                    }
                  }}
                  className={`px-3 py-1.5 text-[10px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
                    secStatus.isBiometricEnrolled
                      ? 'bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/60'
                      : 'bg-[#00FF41] hover:bg-[#00e039] text-black'
                  }`}
                >
                  <ScanFace className="w-3.5 h-3.5" />
                  <span>{secStatus.isBiometricEnrolled ? 'Test FaceID / TouchID' : 'Enroll Biometrics'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#222]">
                <span className="text-gray-400">Biometric Sensor Status:</span>
                <span className="font-bold text-[#00FF41]">
                  {secStatus.isBiometricSupported ? 'Hardware Sensor Detected ✓' : 'Passkey Emulator Ready ✓'}
                </span>
              </div>
            </div>

            {/* 2. Two-Factor Authentication (TOTP / Authenticator App) */}
            <div className="p-4 bg-[#141414] border border-[#2E2E2E] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-[#D4AF37]">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-xs">
                      Two-Factor Authentication (2FA)
                    </div>
                    <div className="text-[10px] text-gray-400 font-sans">
                      Require 6-digit TOTP code (Google Authenticator / Authy) for sensitive trades.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const newState = !secStatus.is2FAEnabled;
                    securityGateway.enable2FA(newState);
                    haptic.playTerminalBlip('click');
                  }}
                  className={`px-3 py-1.5 text-[10px] font-bold uppercase transition-all cursor-pointer ${
                    secStatus.is2FAEnabled
                      ? 'bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-500/40'
                      : 'bg-[#D4AF37] hover:bg-[#c49f27] text-black'
                  }`}
                >
                  {secStatus.is2FAEnabled ? 'Disable 2FA' : 'Enable 2FA'}
                </button>
              </div>

              {secStatus.is2FAEnabled && (
                <div className="p-3 bg-black border border-[#333] space-y-2 text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Authenticator Secret:</span>
                    <code className="text-[#D4AF37] font-mono font-bold bg-[#1A1A1A] px-2 py-0.5 border border-[#333]">
                      {securityGateway.getStored2FASecret()}
                    </code>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Live 6-Digit Code:</span>
                    <strong className="text-[#00FF41] font-mono tracking-widest text-sm">
                      {securityGateway.calculateCurrentTOTP()}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Fallback PIN Passcode */}
            <div className="p-4 bg-[#141414] border border-[#2E2E2E] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-cyan-500/10 border border-cyan-500/40 text-cyan-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-xs">
                      Emergency Master Security PIN
                    </div>
                    <div className="text-[10px] text-gray-400 font-sans">
                      Fallback passcode when hardware sensors or authenticator apps are offline (Default: 7777).
                    </div>
                  </div>
                </div>

                {isEditingPin ? (
                  <div className="flex items-center space-x-1.5">
                    <input
                      type="password"
                      value={newMasterPin}
                      onChange={(e) => setNewMasterPin(e.target.value)}
                      placeholder="4+ digit PIN"
                      className="w-28 bg-black border border-cyan-500/50 px-2 py-1 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newMasterPin.trim().length >= 4) {
                          securityGateway.setFallbackPin(newMasterPin.trim());
                          haptic.playTerminalBlip('success');
                          setIsEditingPin(false);
                          setNewMasterPin('');
                          setPinSavedNotice('Master PIN updated securely.');
                          setTimeout(() => setPinSavedNotice(null), 3500);
                        }
                      }}
                      className="px-2.5 py-1 bg-[#00FF41] text-black font-bold text-[10px] uppercase cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPin(false);
                        setNewMasterPin('');
                      }}
                      className="px-2 py-1 bg-[#1A1A1A] text-gray-400 border border-[#333] text-[10px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingPin(true);
                      setPinSavedNotice(null);
                    }}
                    className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-[#252525] text-cyan-400 border border-cyan-500/40 text-[10px] font-bold uppercase transition-all cursor-pointer"
                  >
                    Change Master PIN
                  </button>
                )}
              </div>
              {pinSavedNotice && (
                <div className="text-[10px] text-[#00FF41] font-bold">{pinSavedNotice}</div>
              )}
            </div>

            {/* Manual Auth Prompt Test */}
            <div className="pt-2 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  setShowAuthGuardModal(true);
                }}
                className="w-full py-2.5 bg-[#181818] hover:bg-[#222] text-[#00FF41] border border-[#00FF41]/40 font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Test Security Auth Guard Prompt Modal</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Diagnostic Handshake Stage-by-Stage Visualizer */}
        {activeTab === 'diagnostic' && (
          <div className="p-4 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#222] pb-2">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-white uppercase text-xs">
                  Bitget Diagnostic Handshake Inspector
                </span>
              </div>
              <button
                type="button"
                onClick={handleRunDiagnosticOnly}
                disabled={isRunningDiagnostic}
                className="px-2.5 py-1 bg-[#1C1C1C] hover:bg-[#282828] text-cyan-400 border border-cyan-500/30 text-[10px] font-bold uppercase flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isRunningDiagnostic ? 'animate-spin' : ''}`} />
                <span>Re-Run Diagnostic</span>
              </button>
            </div>

            {diagnosticResult ? (
              <div className="space-y-3">
                {/* Overall Summary Card */}
                <div className={`p-3.5 border ${
                  diagnosticResult.success 
                    ? 'bg-[#00FF41]/10 border-[#00FF41]/40 text-[#00FF41]' 
                    : 'bg-red-500/10 border-red-500/40 text-red-400'
                }`}>
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      {diagnosticResult.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                      <span>DIAGNOSTIC STATUS: {diagnosticResult.overallStatus}</span>
                    </span>
                    <span className="text-[10px] text-gray-400">
                      Total Handshake Time: {diagnosticResult.diagnosticSummary?.totalLatencyMs || 0}ms
                    </span>
                  </div>
                  {diagnosticResult.error && (
                    <div className="text-white text-xs mt-1.5">
                      {diagnosticResult.error}
                    </div>
                  )}
                  <div className="text-[10px] text-gray-300 font-sans mt-1">
                    <strong>Remediation:</strong> {diagnosticResult.remediation}
                  </div>
                </div>

                {/* Stage Steps */}
                <div className="space-y-2">
                  <div className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">
                    Diagnostic Inspection Stages:
                  </div>

                  {diagnosticResult.stages?.map((s, idx) => (
                    <div 
                      key={idx}
                      className={`p-2.5 border flex items-start justify-between gap-3 ${
                        s.passed ? 'bg-[#121212] border-[#2E2E2E]' : 'bg-red-950/20 border-red-500/30'
                      }`}
                    >
                      <div className="flex items-start space-x-2">
                        {s.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF41] shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-bold text-white text-[11px]">
                            Stage {idx + 1}: {s.stage}
                          </div>
                          <div className="text-[10px] text-gray-400 font-sans mt-0.5">
                            {s.details}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-gray-500 shrink-0 font-mono">
                        {s.latencyMs}ms
                      </span>
                    </div>
                  ))}
                </div>

                {/* Security Summary Matrix */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#222] text-[10px]">
                  <div className="p-2 bg-[#121212] border border-[#222] text-center">
                    <span className="text-gray-500 block">Read Permission</span>
                    <strong className={diagnosticResult.diagnosticSummary?.readPermission ? 'text-[#00FF41]' : 'text-red-400'}>
                      {diagnosticResult.diagnosticSummary?.readPermission ? 'VERIFIED' : 'FAILED'}
                    </strong>
                  </div>
                  <div className="p-2 bg-[#121212] border border-[#222] text-center">
                    <span className="text-gray-500 block">Spot Trade Auth</span>
                    <strong className={diagnosticResult.diagnosticSummary?.tradePermission ? 'text-[#00FF41]' : 'text-red-400'}>
                      {diagnosticResult.diagnosticSummary?.tradePermission ? 'ACTIVE' : 'FAILED'}
                    </strong>
                  </div>
                  <div className="p-2 bg-[#121212] border border-[#222] text-center">
                    <span className="text-gray-500 block">Zero-Withdrawal</span>
                    <strong className={diagnosticResult.diagnosticSummary?.zeroWithdrawalGuaranteed ? 'text-[#00FF41]' : 'text-yellow-400'}>
                      {diagnosticResult.diagnosticSummary?.zeroWithdrawalGuaranteed ? 'GUARANTEED' : 'WARNING'}
                    </strong>
                  </div>
                </div>

              </div>
            ) : (
              <div className="text-center p-8 bg-black border border-[#222] space-y-2">
                <Activity className="w-8 h-8 text-gray-600 mx-auto animate-pulse" />
                <div className="text-gray-300 font-bold">Running Handshake Diagnostics...</div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Live Spot Balances */}
        {activeTab === 'balances' && (
          <div className="p-4 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#222] pb-2">
              <div className="flex items-center space-x-2">
                <Coins className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-bold text-white uppercase text-xs">
                  {isRealAccount ? 'Real Bitget Spot Account Holdings' : 'Simulated Sandbox Portfolio'}
                </span>
              </div>
              <span className="text-[10px] text-gray-400">
                Total Assets: {balances.length}
              </span>
            </div>

            {balances.length === 0 ? (
              <div className="bg-black p-8 text-center border border-[#222] space-y-2">
                <Coins className="w-8 h-8 text-gray-600 mx-auto" />
                <div className="text-gray-300 font-bold">No asset balances found</div>
                <p className="text-[10px] text-gray-500 max-w-sm mx-auto">
                  Deposit USDT or supported tokens on Bitget to view them here, or click Refresh Balance.
                </p>
                <button
                  type="button"
                  onClick={handleRefreshBalances}
                  className="px-3 py-1 bg-[#00FF41] text-black font-bold text-[10px] uppercase mt-2"
                >
                  Refresh Now
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#222] text-[10px] text-gray-500 uppercase">
                      <th className="py-2 px-3">Asset</th>
                      <th className="py-2 px-3">Available</th>
                      <th className="py-2 px-3">In Orders</th>
                      <th className="py-2 px-3 text-right">USD Valuation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A1A1A]">
                    {balances.map((b) => (
                      <tr key={b.coin} className="hover:bg-[#141414]">
                        <td className="py-2.5 px-3">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white">{b.coin}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-gray-200">
                          {b.available.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                        </td>
                        <td className="py-2.5 px-3 text-gray-500">
                          {b.frozen.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-white">
                          ${b.usdValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Security Guide */}
        {activeTab === 'guide' && (
          <div className="p-4 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto text-xs text-gray-300 leading-relaxed font-sans">
            <div className="bg-[#141414] border border-[#2A2A2A] p-3.5 space-y-2">
              <h3 className="font-bold text-white uppercase text-xs font-mono flex items-center gap-1.5 text-[#00FF41]">
                <ShieldCheck className="w-4 h-4" />
                <span>Zero-Withdrawal Hardening Standard</span>
              </h3>
              <p className="text-[11px] text-gray-300">
                To guarantee maximum funds safety, we strictly enforce zero-withdrawal permissions:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-gray-400 pl-2">
                <li>Create your Bitget API Key with <strong>Read</strong> and <strong>Spot Trade</strong> permissions ONLY.</li>
                <li>Never enable Withdrawal permissions for any automated tool.</li>
                <li>Our backend proxy actively drops and rejects all withdrawal, sub-account, and transfer requests.</li>
                <li>Your API Secret is held exclusively in transient memory or AES-GCM 256 client vault and is never stored unencrypted.</li>
              </ul>
            </div>

            <div className="space-y-2 font-mono text-[11px]">
              <div className="text-white font-bold uppercase">Troubleshooting Connection Errors:</div>
              <div className="p-3 bg-black border border-[#222] space-y-2">
                <div>
                  <strong className="text-[#D4AF37]">Error: "Apikey does not exist"</strong>
                  <p className="text-[10px] text-gray-400 font-sans mt-0.5">
                    This means Bitget's HMAC gateway did not find this key. Ensure you created a <strong>System-generated API Key</strong> (HMAC) on Bitget, completed the 2FA confirmation, and entered your custom API Passphrase (not your Bitget login password).
                  </p>
                </div>
                <div>
                  <strong className="text-[#D4AF37]">IP Binding on Bitget:</strong>
                  <p className="text-[10px] text-gray-400 font-sans mt-0.5">
                    If you left "Bind IP address" empty when creating the key on Bitget, that is completely supported and allows connections without IP whitelisting.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="bg-[#141414] border-t border-[#262626] px-4 sm:px-6 py-3 flex items-center justify-between text-[10px] text-gray-400">
          <div className="flex items-center space-x-1.5">
            <Lock className="w-3 h-3 text-[#00FF41]" />
            <span>256-bit Cryptographic Vault Standard</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-[#1C1C1C] hover:bg-[#282828] text-white border border-[#333] font-bold uppercase transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Biometric & 2FA Hardware Auth Guard Modal */}
        <SecurityAuthGuardModal
          isOpen={showAuthGuardModal}
          onClose={() => {
            setShowAuthGuardModal(false);
            setPendingConnectAction(false);
          }}
          onAuthenticated={handleAuthenticatedFromGuard}
          title="Hardware Security Verification"
          description="Authenticate via Touch ID / Face ID or enter your 6-digit Authenticator code to unlock live Bitget API execution."
        />

      </div>
    </div>
  );
};
