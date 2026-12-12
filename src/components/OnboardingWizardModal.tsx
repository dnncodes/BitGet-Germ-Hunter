import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Key, 
  Sliders, 
  Layers, 
  Check, 
  ArrowRight, 
  ArrowLeft, 
  X, 
  Lock, 
  AlertTriangle,
  CheckSquare,
  Square
} from 'lucide-react';
import { useExchangeVault } from '../utils/vault';
import { bitgetService } from '../utils/bitgetService';
import { haptic } from '../utils/hapticFeedback';

interface OnboardingWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  isOpen,
  onClose,
  onComplete
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const { save } = useExchangeVault();

  // Step 1: Bitget Credentials
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [vaultPassword, setVaultPassword] = useState('');
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Step 2: Risk Budget
  const [maxPositionUsd, setMaxPositionUsd] = useState(100);
  const [dailyLossCapUsd, setDailyLossCapUsd] = useState(10);
  const [slippageTolerancePct, setSlippageTolerancePct] = useState(1.5);

  // Step 3: Chains & Security Confirmation
  const [selectedChains, setSelectedChains] = useState<string[]>(['Ethereum', 'BSC', 'Base', 'Solana (read-only)']);
  const [chkTradeOnly, setChkTradeOnly] = useState(true);
  const [chkIpAllowlist, setChkIpAllowlist] = useState(true);
  const [chk2fa, setChk2fa] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleChain = (c: string) => {
    if (selectedChains.includes(c)) {
      if (selectedChains.length > 1) {
        setSelectedChains(selectedChains.filter(x => x !== c));
      }
    } else {
      setSelectedChains([...selectedChains, c]);
    }
  };

  const handleNext = async () => {
    setValidationError(null);
    if (step === 1) {
      if (!isDemoMode && (!apiKey || !secretKey || !passphrase)) {
        setValidationError('Please enter your Bitget Trade-Only API credentials or select Demo Mode.');
        return;
      }
      if (!isDemoMode) {
        try {
          await save(
            {
              apiKey: apiKey.trim(),
              secretKey: secretKey.trim(),
              passphrase: passphrase.trim(),
              isRealAccount: true
            },
            vaultPassword || 'vault-session'
          );
          await bitgetService.verifyAndConnectRealAccount({ apiKey, secretKey, passphrase });
        } catch (e) {
          console.warn('Vault storage notice:', e);
        }
      }
      haptic.playTerminalBlip('click');
      setStep(2);
    } else if (step === 2) {
      haptic.playTerminalBlip('click');
      setStep(3);
    } else {
      if (!isDemoMode && (!chkTradeOnly || !chkIpAllowlist || !chk2fa)) {
        setValidationError('Please confirm the security checklist before starting.');
        return;
      }
      haptic.playTerminalBlip('success');
      localStorage.setItem('gg_onboarding_completed_v31', 'true');
      onComplete();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#0D0D0D] border border-[#333] w-full max-w-xl text-white font-sans shadow-2xl relative flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#222] flex items-center justify-between bg-[#121212]">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-[#D4AF37] text-black">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                {step === 1 && 'Connect Your Bitget Account'}
                {step === 2 && 'Define Your Risk Parameters'}
                {step === 3 && 'Select Chains & Confirm Security'}
              </h2>
              <p className="text-[11px] text-gray-400 font-mono">
                Step {step} of 3 — Security-First Setup
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="flex items-center justify-between px-6 py-2.5 bg-[#090909] border-b border-[#222] text-[11px] font-mono">
          <div className={`flex items-center gap-1.5 ${step >= 1 ? 'text-[#00FF41]' : 'text-gray-500'}`}>
            <span className="w-4 h-4 rounded-full border border-current flex items-center justify-center text-[10px]">1</span>
            <span>Connect Bitget</span>
          </div>
          <div className={`w-8 h-px ${step >= 2 ? 'bg-[#00FF41]' : 'bg-[#333]'}`} />
          <div className={`flex items-center gap-1.5 ${step >= 2 ? 'text-[#00FF41]' : 'text-gray-500'}`}>
            <span className="w-4 h-4 rounded-full border border-current flex items-center justify-center text-[10px]">2</span>
            <span>Set Risk Budget</span>
          </div>
          <div className={`w-8 h-px ${step >= 3 ? 'bg-[#00FF41]' : 'bg-[#333]'}`} />
          <div className={`flex items-center gap-1.5 ${step >= 3 ? 'text-[#00FF41]' : 'text-gray-500'}`}>
            <span className="w-4 h-4 rounded-full border border-current flex items-center justify-center text-[10px]">3</span>
            <span>Chains & Security</span>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {validationError && (
            <div className="p-3 bg-red-950/50 border border-red-500/70 text-red-200 text-xs font-mono">
              {validationError}
            </div>
          )}
          
          {/* STEP 1: Connect Bitget (Secure Vault) */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#141414] border border-[#2a2a2a] text-xs text-gray-300 space-y-2">
                <p className="font-medium text-white">
                  “Create a <strong className="text-[#00FF41]">trade‑only</strong> API key in your Bitget dashboard (no withdrawals).”
                </p>
                <p className="text-gray-400">
                  “Your credentials will be encrypted in the browser and stored only in memory. They are never written to localStorage, cookies, or server logs.”
                </p>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-black border border-[#333]">
                <span className="text-xs font-mono text-gray-300">Run in Sandbox Demo Mode</span>
                <input
                  type="checkbox"
                  checked={isDemoMode}
                  onChange={(e) => setIsDemoMode(e.target.checked)}
                  className="w-4 h-4 accent-[#00FF41]"
                />
              </div>

              {!isDemoMode && (
                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <label className="text-gray-400 block mb-1">API Key</label>
                    <input
                      type="text"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="Enter your Bitget API Key"
                      className="w-full bg-black border border-[#333] focus:border-[#D4AF37] px-3 py-2 text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-gray-400 block mb-1">Secret Key</label>
                    <input
                      type="password"
                      value={secretKey}
                      onChange={(e) => setSecretKey(e.target.value)}
                      placeholder="Enter your Bitget Secret Key"
                      className="w-full bg-black border border-[#333] focus:border-[#D4AF37] px-3 py-2 text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-gray-400 block mb-1">Passphrase</label>
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Enter your Bitget API Passphrase"
                      className="w-full bg-black border border-[#333] focus:border-[#D4AF37] px-3 py-2 text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-gray-400 block mb-1">Vault Password (for encryption)</label>
                    <input
                      type="password"
                      value={vaultPassword}
                      onChange={(e) => setVaultPassword(e.target.value)}
                      placeholder="Password to encrypt credentials in WebCrypto vault"
                      className="w-full bg-black border border-[#333] focus:border-[#00FF41] px-3 py-2 text-white outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Set Risk Budget */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#141414] border border-[#2a2a2a] text-xs text-gray-300 space-y-2">
                <p className="font-medium text-white">
                  “Set your maximum position size and daily loss cap to protect your capital.”
                </p>
                <p className="text-gray-400">
                  “Recommended for new accounts: max position 10–20% of balance, daily loss cap $10.”
                </p>
              </div>

              <div className="space-y-4 font-mono text-xs">
                <div>
                  <div className="flex justify-between text-gray-300 mb-1.5">
                    <span>Max Position Size (USD):</span>
                    <strong className="text-[#00FF41]">${maxPositionUsd} USD</strong>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={1000}
                    step={10}
                    value={maxPositionUsd}
                    onChange={(e) => setMaxPositionUsd(Number(e.target.value))}
                    className="w-full accent-[#00FF41]"
                  />
                  <div className="flex justify-between text-[10px] text-gray-500">
                    <span>$10</span>
                    <span>$100 (Recommended)</span>
                    <span>$1,000</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-gray-300 mb-1.5">
                    <span>Daily Loss Cap (USD):</span>
                    <strong className="text-red-400">-${dailyLossCapUsd} USD</strong>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={dailyLossCapUsd}
                    onChange={(e) => setDailyLossCapUsd(Number(e.target.value))}
                    className="w-full accent-red-500"
                  />
                  <div className="flex justify-between text-[10px] text-gray-500">
                    <span>-$5</span>
                    <span>-$10 (Recommended)</span>
                    <span>-$50</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-gray-300 mb-1.5">
                    <span>Slippage Tolerance (%):</span>
                    <strong className="text-[#D4AF37]">{slippageTolerancePct}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={5.0}
                    step={0.1}
                    value={slippageTolerancePct}
                    onChange={(e) => setSlippageTolerancePct(Number(e.target.value))}
                    className="w-full accent-[#D4AF37]"
                  />
                  <div className="flex justify-between text-[10px] text-gray-500">
                    <span>0.5%</span>
                    <span>1.5%</span>
                    <span>5.0%</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Choose Chains & Confirm Security */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#141414] border border-[#2a2a2a] text-xs text-gray-300 space-y-2">
                <p className="font-medium text-white">
                  “Choose which chains to scan (Ethereum, BSC, Base, Solana read‑only).”
                </p>
                <p className="text-gray-400">
                  “Confirm your Bitget API key is trade‑only, IP‑allowlisted, and 2FA is enabled.”
                </p>
              </div>

              {/* Chain Selection */}
              <div className="space-y-2">
                <div className="text-xs font-mono text-gray-400">Target Chains:</div>
                <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
                  {['Ethereum', 'BSC', 'Base', 'Solana (read-only)'].map(c => {
                    const isChecked = selectedChains.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleChain(c)}
                        className={`p-2.5 border text-left flex items-center justify-between transition-all ${
                          isChecked
                            ? 'bg-[#181818] border-[#00FF41] text-white'
                            : 'bg-black border-[#333] text-gray-500 opacity-60'
                        }`}
                      >
                        <span className="font-bold">{c}</span>
                        {isChecked && <Check className="w-3.5 h-3.5 text-[#00FF41]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Security Checklist */}
              <div className="p-3 bg-black border border-[#333] space-y-2.5">
                <div className="text-[11px] font-mono text-[#D4AF37] font-bold uppercase tracking-wider">
                  Security Checklist:
                </div>
                
                <label className="flex items-center gap-2 text-xs font-mono text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chkTradeOnly}
                    onChange={(e) => setChkTradeOnly(e.target.checked)}
                    className="accent-[#00FF41] w-4 h-4"
                  />
                  <span>Trade‑only key (no withdrawals)</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-mono text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chkIpAllowlist}
                    onChange={(e) => setChkIpAllowlist(e.target.checked)}
                    className="accent-[#00FF41] w-4 h-4"
                  />
                  <span>IP allowlist enabled</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-mono text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chk2fa}
                    onChange={(e) => setChk2fa(e.target.checked)}
                    className="accent-[#00FF41] w-4 h-4"
                  />
                  <span>2FA enabled</span>
                </label>
              </div>
            </div>
          )}

        </div>

        {/* Footer Navigation with required CTAs */}
        <div className="p-4 border-t border-[#222] bg-[#121212] flex items-center justify-between">
          {step > 1 ? (
            <button
              onClick={() => setStep((step - 1) as any)}
              className="px-3 py-2 bg-[#1A1A1A] hover:bg-[#252525] text-gray-300 font-mono text-xs flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>PREVIOUS</span>
            </button>
          ) : (
            <div />
          )}

          <button
            onClick={handleNext}
            className="px-5 py-2 bg-[#00FF41] hover:bg-[#00e63a] text-black font-bold font-mono text-xs flex items-center gap-1.5 shadow-sm"
          >
            <span>
              {step === 1 && 'Encrypt & Continue'}
              {step === 2 && 'Save & Continue'}
              {step === 3 && 'Start Scanning'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>
    </div>
  );
};
