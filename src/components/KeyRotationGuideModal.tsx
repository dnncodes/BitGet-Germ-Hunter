// src/components/KeyRotationGuideModal.tsx
import React, { useState } from 'react';
import { Key, ShieldAlert, CheckCircle2, ArrowRight, ExternalLink, Trash2, Clock } from 'lucide-react';
import { useExchangeVault } from '../utils/vault';

interface KeyRotationGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVaultModal?: () => void;
}

export function KeyRotationGuideModal({ isOpen, onClose, onOpenVaultModal }: KeyRotationGuideModalProps) {
  const { metadata } = useExchangeVault();
  const [activeStep, setActiveStep] = useState<number>(1);

  if (!isOpen) return null;

  const steps = [
    {
      step: 1,
      title: 'Log in to Bitget',
      description: 'Go to bitget.com and securely log in with your account credentials and 2FA.',
      badge: 'Bitget Portal'
    },
    {
      step: 2,
      title: 'Navigate to API Management',
      description: 'Click your Profile Icon in the top-right corner → select API Management (or Account → API).',
      badge: 'Profile Settings'
    },
    {
      step: 3,
      title: 'Create a New Key',
      description: 'Click "Create API Key". Name it descriptively (e.g. GoldenGermHunter_2026Q4). Select Spot/Margin Trade permission only. Strictly DO NOT enable Withdraw. Set your IP allowlist and complete 2FA.',
      badge: 'Trade-Only Key'
    },
    {
      step: 4,
      title: 'Save Credentials Securely',
      description: 'Copy the new API Key, Secret Key, and Passphrase. Paste them into Golden Germ Hunter’s Security Center → Vault and encrypt them with your master vault password.',
      badge: 'WebCrypto Vault'
    },
    {
      step: 5,
      title: 'Delete the Old Key',
      description: 'In Bitget API Management, find your expired or previous API key (e.g. GoldenGermHunter_2026Q3), click "Delete", and confirm. This guarantees only your fresh key is active.',
      badge: 'Zero Leaks'
    },
    {
      step: 6,
      title: 'Verify Functionality',
      description: 'In Golden Germ Hunter, unlock your vault and run a small test order or balance query to verify end-to-end HMAC signature authorization.',
      badge: 'Verification'
    }
  ];

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#121212] border border-[#D4AF37] max-w-2xl w-full flex flex-col shadow-2xl overflow-hidden font-mono">
        {/* Header */}
        <div className="p-4 bg-[#1A1A1A] border-b border-[#333] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-none bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center">
              <Key className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm uppercase">
                How to Rotate Your Bitget API Keys (Every 90 Days)
              </h3>
              <p className="text-[11px] text-gray-400 font-sans">
                Limit exposure from undetected leaks by routinely rotating institutional exchange keys.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Current Key Status Bar */}
        <div className="bg-black border-b border-[#262626] px-4 py-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <Clock className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-gray-400">Current Key Age:</span>
            <span className={`font-bold ${metadata.rotationRecommended ? 'text-amber-400' : 'text-[#00FF41]'}`}>
              {metadata.keyAgeDays} days
            </span>
          </div>
          <span className={`px-2 py-0.5 text-[10px] font-bold border ${
            metadata.rotationRecommended
              ? 'bg-amber-950/60 text-amber-300 border-amber-500'
              : 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/40'
          }`}>
            {metadata.rotationRecommended ? 'ROTATION RECOMMENDED (≥90d)' : 'KEY ACTIVE & HEALTHY'}
          </span>
        </div>

        {/* Steps List */}
        <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
          {steps.map((s) => (
            <div
              key={s.step}
              onClick={() => setActiveStep(s.step)}
              className={`p-3 border cursor-pointer transition-all ${
                activeStep === s.step
                  ? 'bg-black border-[#D4AF37] shadow-[0_0_10px_rgba(212,175,55,0.15)]'
                  : 'bg-[#151515] border-[#2A2A2A] hover:border-[#444]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start space-x-3">
                  <span className={`w-6 h-6 shrink-0 flex items-center justify-center font-bold text-xs ${
                    activeStep === s.step ? 'bg-[#D4AF37] text-black' : 'bg-[#222] text-gray-400'
                  }`}>
                    {s.step}
                  </span>
                  <div>
                    <h4 className="font-bold text-white text-xs mb-1">{s.title}</h4>
                    <p className="text-[11px] text-gray-300 font-sans leading-relaxed">
                      {s.description}
                    </p>
                  </div>
                </div>
                <span className="px-1.5 py-0.5 bg-[#222] text-gray-400 text-[9px] uppercase tracking-wider shrink-0 border border-[#333]">
                  {s.badge}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Action Footer */}
        <div className="p-4 bg-[#181818] border-t border-[#333] flex items-center justify-between">
          <a
            href="https://www.bitget.com/account/newapi"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[#D4AF37] hover:underline flex items-center gap-1 font-mono"
          >
            <span>Open Bitget API Management</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="flex items-center space-x-2">
            {onOpenVaultModal && (
              <button
                onClick={() => {
                  onClose();
                  onOpenVaultModal();
                }}
                className="px-3.5 py-1.5 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold text-xs transition-colors"
              >
                Update Vault Credentials
              </button>
            )}
            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-[#2A2A2A] hover:bg-[#333] text-white text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
