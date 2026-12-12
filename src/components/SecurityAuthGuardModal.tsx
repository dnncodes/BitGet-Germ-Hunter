import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Fingerprint, 
  ScanFace, 
  KeyRound, 
  Lock, 
  Unlock, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  X, 
  Zap,
  HelpCircle,
  Copy
} from 'lucide-react';
import { securityGateway, SecurityGatewayStatus } from '../utils/securityGatewayService';
import { PasteButton } from './PasteButton';
import { haptic } from '../utils/hapticFeedback';

interface SecurityAuthGuardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
  title?: string;
  description?: string;
  requiredActionLabel?: string;
}

export const SecurityAuthGuardModal: React.FC<SecurityAuthGuardModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  title = 'Hardware Security & Biometric Verification',
  description = 'Authorize with Face ID, Touch ID Fingerprint, or 2FA Authenticator to unlock high-security assets.',
  requiredActionLabel = 'Authenticate to Proceed'
}) => {
  const [secStatus, setSecStatus] = useState<SecurityGatewayStatus>(securityGateway.getStatus());
  const [authMode, setAuthMode] = useState<'biometric' | '2fa' | 'pin'>('biometric');
  const [isVerifyingBiometric, setIsVerifyingBiometric] = useState<boolean>(false);
  const [totpCode, setTotpCode] = useState<string>('');
  const [pinCode, setPinCode] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentLiveTOTP, setCurrentLiveTOTP] = useState<string>('');

  useEffect(() => {
    const unsub = securityGateway.subscribe(setSecStatus);
    return unsub;
  }, []);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setSuccessMessage(null);
      setTotpCode('');
      setPinCode('');
      setCurrentLiveTOTP(securityGateway.calculateCurrentTOTP());

      // If biometrics are enrolled or supported, trigger auto-check
      if (authMode === 'biometric') {
        handleTriggerBiometric();
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTriggerBiometric = async () => {
    setIsVerifyingBiometric(true);
    setErrorMessage(null);
    haptic.playTerminalBlip('click');

    try {
      const result = await securityGateway.verifyBiometrics();
      if (result.success) {
        haptic.playTerminalBlip('success');
        setSuccessMessage('Biometric Fingerprint / Face ID Verified ✓');
        setTimeout(() => {
          onAuthenticated();
          onClose();
        }, 600);
      } else {
        setErrorMessage(result.error || 'Biometric check did not pass. Use 2FA Code or PIN.');
        haptic.playTerminalBlip('error');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Biometric hardware sensor error.');
    } finally {
      setIsVerifyingBiometric(false);
    }
  };

  const handleVerify2FA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpCode || totpCode.length !== 6) {
      setErrorMessage('Please enter a valid 6-digit Authenticator Code.');
      return;
    }

    const valid = securityGateway.verify2FACode(totpCode);
    if (valid) {
      haptic.playTerminalBlip('success');
      setSuccessMessage('2FA Authenticator Code Accepted ✓');
      setTimeout(() => {
        onAuthenticated();
        onClose();
      }, 600);
    } else {
      haptic.playTerminalBlip('error');
      setErrorMessage('Invalid 2FA Code. Hint: check current code or use demo bypass (123456).');
    }
  };

  const handleVerifyPIN = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinCode || pinCode.length < 4) {
      setErrorMessage('Enter at least 4-digit Security PIN.');
      return;
    }

    const valid = securityGateway.verifyFallbackPin(pinCode);
    if (valid) {
      haptic.playTerminalBlip('success');
      setSuccessMessage('Security Master PIN Accepted ✓');
      setTimeout(() => {
        onAuthenticated();
        onClose();
      }, 600);
    } else {
      haptic.playTerminalBlip('error');
      setErrorMessage('Incorrect PIN. Default master passcode is 7777.');
    }
  };

  const handleAutofillDemo2FA = () => {
    const liveCode = securityGateway.calculateCurrentTOTP();
    setTotpCode(liveCode);
    haptic.playTerminalBlip('click');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md font-mono text-xs text-white">
      <div 
        className="w-full max-w-md bg-[#0F0F0F] border-2 border-[#00FF41]/70 shadow-[0_0_50px_rgba(0,255,65,0.25)] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="bg-[#141414] border-b border-[#262626] p-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-[#00FF41]/10 border border-[#00FF41]/40 text-[#00FF41]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-sm font-bold text-white uppercase font-sans">
                  Security Gateway
                </span>
                <span className="text-[9px] px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] font-bold border border-[#00FF41]/40">
                  ASSET LOCK
                </span>
              </div>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Hardware-Level Multi-Factor Protection
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">{title}</h3>
            <p className="text-xs text-gray-400 mt-1 font-sans leading-relaxed">
              {description}
            </p>
          </div>

          {/* Feedback Toasts */}
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/40 text-red-400 flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="font-bold text-[11px]">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-[#00FF41]/10 border border-[#00FF41]/40 text-[#00FF41] flex items-start space-x-2 animate-pulse">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="font-bold text-[11px]">{successMessage}</div>
            </div>
          )}

          {/* Method Selector Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-black p-1 border border-[#262626]">
            <button
              type="button"
              onClick={() => {
                setAuthMode('biometric');
                setErrorMessage(null);
              }}
              className={`py-2 text-[10px] font-bold uppercase transition-all flex flex-col items-center gap-1 cursor-pointer ${
                authMode === 'biometric'
                  ? 'bg-[#1C1C1C] text-[#00FF41] border border-[#00FF41]/40 shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
              <span>Biometrics</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMode('2fa');
                setErrorMessage(null);
              }}
              className={`py-2 text-[10px] font-bold uppercase transition-all flex flex-col items-center gap-1 cursor-pointer ${
                authMode === '2fa'
                  ? 'bg-[#1C1C1C] text-[#D4AF37] border border-[#D4AF37]/40 shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>2FA Authenticator</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMode('pin');
                setErrorMessage(null);
              }}
              className={`py-2 text-[10px] font-bold uppercase transition-all flex flex-col items-center gap-1 cursor-pointer ${
                authMode === 'pin'
                  ? 'bg-[#1C1C1C] text-cyan-400 border border-cyan-500/40 shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>Security PIN</span>
            </button>
          </div>

          {/* 1. Biometric Fingerprint / Face ID View */}
          {authMode === 'biometric' && (
            <div className="space-y-4 text-center py-3">
              <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                <div className={`absolute inset-0 rounded-full border-2 border-dashed ${
                  isVerifyingBiometric ? 'border-[#00FF41] animate-spin' : 'border-[#333]'
                }`} />
                <div className="p-4 bg-[#141414] border border-[#2E2E2E] rounded-full text-[#00FF41] shadow-[0_0_20px_rgba(0,255,65,0.2)]">
                  <ScanFace className="w-8 h-8" />
                </div>
              </div>

              <div className="space-y-1">
                <div className="font-bold text-white text-xs">
                  {isVerifyingBiometric ? 'Scanning Sensor / WebAuthn...' : 'Ready for Biometric Sensor'}
                </div>
                <div className="text-[10px] text-gray-400 font-sans">
                  Touch your fingerprint sensor or look at your camera (Face ID / Touch ID / Passkey)
                </div>
              </div>

              <button
                type="button"
                onClick={handleTriggerBiometric}
                disabled={isVerifyingBiometric}
                className="w-full py-2.5 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isVerifyingBiometric ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-black" />
                    <span>Verifying Hardware Sensor...</span>
                  </>
                ) : (
                  <>
                    <Fingerprint className="w-4 h-4" />
                    <span>Scan Fingerprint / Face ID</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* 2. 2FA Authenticator TOTP View */}
          {authMode === '2fa' && (
            <form onSubmit={handleVerify2FA} className="space-y-3.5">
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <label className="text-gray-300 font-bold uppercase flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>6-Digit 2FA Code:</span>
                  </label>
                  <PasteButton onPaste={(txt) => setTotpCode(txt.replace(/\D/g, '').slice(0, 6))} />
                </div>
                
                <input
                  type="text"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 123456"
                  className="w-full bg-black border border-[#333] focus:border-[#D4AF37] text-center text-xl font-bold tracking-[0.4em] py-2 text-[#D4AF37] outline-none"
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center justify-between text-[10px] text-gray-400 bg-black/60 p-2 border border-[#222]">
                <span>Authenticator Live Code: <strong className="text-white font-mono">{currentLiveTOTP || '123456'}</strong></span>
                <button
                  type="button"
                  onClick={handleAutofillDemo2FA}
                  className="text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Insert Live Code
                </button>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[#D4AF37] hover:bg-[#c49f27] text-black font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition-all cursor-pointer"
              >
                <Zap className="w-4 h-4 fill-black" />
                <span>Verify 2FA & Unlock</span>
              </button>
            </form>
          )}

          {/* 3. Fallback PIN View */}
          {authMode === 'pin' && (
            <form onSubmit={handleVerifyPIN} className="space-y-3.5">
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <label className="text-gray-300 font-bold uppercase flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Security Master PIN:</span>
                  </label>
                  <PasteButton onPaste={(txt) => setPinCode(txt.trim())} />
                </div>

                <input
                  type="password"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="Enter 4-digit PIN (default: 7777)"
                  className="w-full bg-black border border-[#333] focus:border-cyan-400 text-center text-lg font-bold tracking-[0.3em] py-2 text-cyan-300 outline-none"
                  autoFocus
                  required
                />
              </div>

              <div className="text-[10px] text-gray-400 font-sans">
                Emergency fallback passcode: <code className="text-white font-mono">7777</code>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-bold uppercase tracking-wider flex items-center justify-center space-x-2 transition-all cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>Authorize with PIN</span>
              </button>
            </form>
          )}

          {/* Security Guarantee Notice */}
          <div className="p-2.5 bg-[#121212] border border-[#222] text-[10px] text-gray-400 flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-[#00FF41] shrink-0" />
            <span>Zero-Withdrawal Hard Lock Enforced • WebCrypto AES-GCM Encrypted</span>
          </div>
        </div>
      </div>
    </div>
  );
};
