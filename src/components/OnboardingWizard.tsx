// src/components/OnboardingWizard.tsx
import React, { useState } from 'react';
import { useExchangeVault, BitgetCredentials } from '../utils/vault';
import { ShieldCheck, Lock, AlertTriangle, Key, Shield, CheckCircle2 } from 'lucide-react';

type Step = 'connect' | 'risk' | 'security';

export function OnboardingWizard({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<Step>('connect');
  const { save } = useExchangeVault();
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1: Connect Bitget
  const [creds, setCreds] = useState<BitgetCredentials>({
    apiKey: '',
    secretKey: '',
    passphrase: '',
  });
  const [vaultPassword, setVaultPassword] = useState('');

  // Step 2: Risk Budget
  const [maxPosition, setMaxPosition] = useState<number>(5);
  const [dailyLossCap, setDailyLossCap] = useState<number>(10);
  const [slippageTol, setSlippageTol] = useState<number>(2);

  // Step 3: Security Checklist
  const [checks, setChecks] = useState({
    tradeOnly: false,
    ipAllowlist: false,
    twoFA: false,
  });

  const handleConnect = async () => {
    setErrorMsg(null);
    if (!creds.apiKey.trim() || !creds.secretKey.trim() || !creds.passphrase.trim()) {
      setErrorMsg('All Bitget API credential fields are strictly required.');
      return;
    }
    if (vaultPassword.length < 6) {
      setErrorMsg('Vault encryption password must be at least 6 characters.');
      return;
    }

    setIsSaving(true);
    try {
      await save(creds, vaultPassword);
      setStep('risk');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to encrypt credentials in WebCrypto vault.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRisk = () => {
    // Persist risk budget parameters to localStorage
    try {
      localStorage.setItem('ggh_risk_budget', JSON.stringify({
        maxPosition,
        dailyLossCap,
        slippageTol,
        savedAt: Date.now()
      }));
    } catch {}
    setStep('security');
  };

  const handleFinish = () => {
    if (!checks.tradeOnly || !checks.ipAllowlist || !checks.twoFA) {
      setErrorMsg('Please confirm all three security checklist guardrails before proceeding.');
      return;
    }
    onComplete();
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-[#121212] border border-[#333] text-white font-mono shadow-2xl">
      {/* Step Indicator */}
      <div className="flex items-center justify-between border-b border-[#262626] pb-4 mb-6">
        <div className="flex items-center space-x-2">
          <Shield className="w-5 h-5 text-[#00FF41]" />
          <span className="text-xs uppercase tracking-widest text-[#D4AF37] font-bold">
            Institutional Setup Wizard v3.1
          </span>
        </div>
        <div className="flex items-center space-x-2 text-[10px] uppercase">
          <span className={`px-2 py-0.5 border ${step === 'connect' ? 'border-[#00FF41] text-[#00FF41] bg-[#00FF41]/10 font-bold' : 'border-[#333] text-gray-500'}`}>
            1. Connect
          </span>
          <span className="text-gray-600">→</span>
          <span className={`px-2 py-0.5 border ${step === 'risk' ? 'border-[#00FF41] text-[#00FF41] bg-[#00FF41]/10 font-bold' : 'border-[#333] text-gray-500'}`}>
            2. Risk Budget
          </span>
          <span className="text-gray-600">→</span>
          <span className={`px-2 py-0.5 border ${step === 'security' ? 'border-[#00FF41] text-[#00FF41] bg-[#00FF41]/10 font-bold' : 'border-[#333] text-gray-500'}`}>
            3. Security
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 bg-red-950/70 border border-red-500/80 text-red-400 text-xs flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === 'connect' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
              <Key className="w-4 h-4 text-[#D4AF37]" />
              Connect Your Bitget Account
            </h2>
            <p className="text-xs text-gray-400 font-sans leading-relaxed">
              Create a trade‑only API key (no withdrawals permitted). Your credentials are encrypted in-memory via AES‑GCM‑256 and never leave your browser or touch server storage.
            </p>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[10px] text-gray-400 uppercase mb-1">Bitget API Key (V2)</label>
              <input
                id="wizard-input-apikey"
                className="w-full p-2.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                placeholder="bg_xxxxxxxxxxxxxxxxxxxx"
                value={creds.apiKey}
                onChange={(e) => setCreds({ ...creds, apiKey: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 uppercase mb-1">Bitget Secret Key</label>
              <input
                id="wizard-input-secret"
                type="password"
                className="w-full p-2.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                placeholder="••••••••••••••••••••••••••••••••"
                value={creds.secretKey}
                onChange={(e) => setCreds({ ...creds, secretKey: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 uppercase mb-1">Bitget Passphrase</label>
              <input
                id="wizard-input-passphrase"
                type="password"
                className="w-full p-2.5 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                placeholder="Passphrase specified during API key generation"
                value={creds.passphrase}
                onChange={(e) => setCreds({ ...creds, passphrase: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 uppercase mb-1 flex items-center justify-between">
                <span>Vault Encryption Password</span>
                <span className="text-gray-500 font-normal">Min 6 characters (In-Memory AES-GCM)</span>
              </label>
              <input
                id="wizard-input-vaultpass"
                type="password"
                className="w-full p-2.5 bg-black border border-[#00FF41]/40 text-xs font-mono text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
                placeholder="Master password to lock/unlock local vault session"
                value={vaultPassword}
                onChange={(e) => setVaultPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              id="wizard-btn-encrypt-continue"
              disabled={isSaving}
              className="px-5 py-2.5 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold text-xs flex items-center space-x-2 transition-all shadow-[0_0_15px_rgba(0,255,65,0.25)] cursor-pointer disabled:opacity-50"
              onClick={handleConnect}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Encrypting...' : 'Encrypt & Continue'}</span>
            </button>
          </div>
        </div>
      )}

      {step === 'risk' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00FF41]" />
              Define Your Risk Parameters
            </h2>
            <p className="text-xs text-gray-400 font-sans leading-relaxed">
              Enforce strict risk controls. Every execution will be pre-flight checked against these bounds to prevent account drawdown.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block bg-black p-3 border border-[#262626]">
              <span className="block text-xs font-bold text-gray-300 uppercase mb-1">Max Position Size (% of Portfolio)</span>
              <p className="text-[11px] text-gray-500 font-sans mb-2">Hard cap per single token allocation. Recommended 2-5%.</p>
              <input
                type="number"
                min="0.5"
                max="25"
                step="0.5"
                className="w-full p-2 bg-[#121212] border border-[#333] text-sm font-mono text-[#00FF41] focus:outline-none"
                value={maxPosition}
                onChange={(e) => setMaxPosition(Number(e.target.value))}
              />
            </label>

            <label className="block bg-black p-3 border border-[#262626]">
              <span className="block text-xs font-bold text-gray-300 uppercase mb-1">Daily Loss Cap (%)</span>
              <p className="text-[11px] text-gray-500 font-sans mb-2">Circuit breaker automatically blocks further trades if portfolio drops by this threshold in 24h.</p>
              <input
                type="number"
                min="1"
                max="50"
                step="1"
                className="w-full p-2 bg-[#121212] border border-[#333] text-sm font-mono text-[#D4AF37] focus:outline-none"
                value={dailyLossCap}
                onChange={(e) => setDailyLossCap(Number(e.target.value))}
              />
            </label>

            <label className="block bg-black p-3 border border-[#262626]">
              <span className="block text-xs font-bold text-gray-300 uppercase mb-1">Slippage Tolerance (%)</span>
              <p className="text-[11px] text-gray-500 font-sans mb-2">Orders reject if orderbook depth would cause slippage higher than this percentage.</p>
              <input
                type="number"
                min="0.5"
                max="10"
                step="0.5"
                className="w-full p-2 bg-[#121212] border border-[#333] text-sm font-mono text-white focus:outline-none"
                value={slippageTol}
                onChange={(e) => setSlippageTol(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="pt-2 flex justify-between">
            <button
              className="px-4 py-2 bg-transparent text-gray-400 hover:text-white text-xs border border-[#333]"
              onClick={() => setStep('connect')}
            >
              Back
            </button>
            <button
              id="wizard-btn-save-risk"
              className="px-5 py-2.5 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold text-xs flex items-center space-x-2 transition-all shadow-[0_0_15px_rgba(0,255,65,0.25)] cursor-pointer"
              onClick={handleRisk}
            >
              <span>Save & Continue</span>
            </button>
          </div>
        </div>
      )}

      {step === 'security' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00FF41]" />
              Confirm Security Checklist
            </h2>
            <p className="text-xs text-gray-400 font-sans leading-relaxed">
              Verify that your Bitget API credentials conform to institutional security standards. All checks must be affirmed.
            </p>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start space-x-3 p-3 bg-black border border-[#262626] cursor-pointer hover:border-[#444] transition-colors">
              <input
                type="checkbox"
                className="mt-1 w-4 h-4 accent-[#00FF41] cursor-pointer"
                checked={checks.tradeOnly}
                onChange={(e) => setChecks({ ...checks, tradeOnly: e.target.checked })}
              />
              <div className="text-xs">
                <span className="font-bold text-white block">Trade‑only permission enabled</span>
                <span className="text-gray-500 text-[11px] font-sans">Withdrawal permissions are strictly disabled in Bitget API Management.</span>
              </div>
            </label>

            <label className="flex items-start space-x-3 p-3 bg-black border border-[#262626] cursor-pointer hover:border-[#444] transition-colors">
              <input
                type="checkbox"
                className="mt-1 w-4 h-4 accent-[#00FF41] cursor-pointer"
                checked={checks.ipAllowlist}
                onChange={(e) => setChecks({ ...checks, ipAllowlist: e.target.checked })}
              />
              <div className="text-xs">
                <span className="font-bold text-white block">IP allowlist configured</span>
                <span className="text-gray-500 text-[11px] font-sans">API key is restricted to allowlisted IP addresses or current device.</span>
              </div>
            </label>

            <label className="flex items-start space-x-3 p-3 bg-black border border-[#262626] cursor-pointer hover:border-[#444] transition-colors">
              <input
                type="checkbox"
                className="mt-1 w-4 h-4 accent-[#00FF41] cursor-pointer"
                checked={checks.twoFA}
                onChange={(e) => setChecks({ ...checks, twoFA: e.target.checked })}
              />
              <div className="text-xs">
                <span className="font-bold text-white block">Two-Factor Authentication (2FA) active</span>
                <span className="text-gray-500 text-[11px] font-sans">Bitget account is guarded with Google Authenticator or hardware security key.</span>
              </div>
            </label>
          </div>

          <div className="pt-2 flex justify-between">
            <button
              className="px-4 py-2 bg-transparent text-gray-400 hover:text-white text-xs border border-[#333]"
              onClick={() => setStep('risk')}
            >
              Back
            </button>
            <button
              id="wizard-btn-finish"
              className="px-6 py-2.5 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold text-xs flex items-center space-x-2 transition-all shadow-[0_0_15px_rgba(0,255,65,0.25)] cursor-pointer"
              onClick={handleFinish}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Start Scanning</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
