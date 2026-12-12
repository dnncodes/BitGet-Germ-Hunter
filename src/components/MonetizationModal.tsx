import React, { useState } from 'react';
import { 
  Crown, 
  Check, 
  X, 
  ExternalLink, 
  Sparkles, 
  ShieldCheck, 
  TrendingUp, 
  Zap, 
  Copy, 
  Send,
  Building,
  HelpCircle,
  AlertCircle
} from 'lucide-react';
import { 
  SUBSCRIPTION_TIERS, 
  AFFILIATE_CONFIG, 
  monetizationService, 
  SubscriptionTierId 
} from '../utils/monetizationConfig';
import { copyToClipboardSafe } from '../utils/clipboard';
import { haptic } from '../utils/hapticFeedback';

interface MonetizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTierChanged?: (tier: SubscriptionTierId) => void;
  initialTab?: 'tiers' | 'bitget_rebate' | 'vip_signals';
}

export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  isOpen,
  onClose,
  onTierChanged,
  initialTab = 'tiers'
}) => {
  const [activeTab, setActiveTab] = useState<'tiers' | 'bitget_rebate' | 'vip_signals'>(initialTab);
  const [currentTier, setCurrentTier] = useState<SubscriptionTierId>(monetizationService.getActiveTier());
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [copiedCode, setCopiedCode] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  if (!isOpen) return null;

  const usage = monetizationService.getScanUsage();

  const handleSelectTier = (tierId: SubscriptionTierId) => {
    monetizationService.setActiveTier(tierId);
    setCurrentTier(tierId);
    haptic.playTerminalBlip('success');
    setSuccessToast(`Plan updated to ${SUBSCRIPTION_TIERS[tierId].name}!`);
    setTimeout(() => setSuccessToast(null), 3000);
    if (onTierChanged) {
      onTierChanged(tierId);
    }
  };

  const handleCopyReferral = () => {
    copyToClipboardSafe(AFFILIATE_CONFIG.bitget.referralCode);
    setCopiedCode(true);
    haptic.playTerminalBlip('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md">
      <div className="bg-[#0B0B0B] border border-[#2D2D2D] w-full max-w-4xl max-h-[92vh] overflow-y-auto font-mono text-xs text-gray-200 shadow-2xl relative flex flex-col">
        
        {/* Header */}
        <div className="p-4 border-b border-[#222] flex items-center justify-between bg-black sticky top-0 z-20">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded bg-[#D4AF37]/10 border border-[#D4AF37]/40 flex items-center justify-center">
              <Crown className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                  Terminal Access & Monetization Hub
                </h2>
                <span className="px-1.5 py-0.5 text-[9px] bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 uppercase font-bold">
                  v3.2 Grounded
                </span>
              </div>
              <p className="text-[10px] text-gray-400">
                Transparent institutional pricing, Bitget VIP fee rebates, and high-ARRS alpha feeds
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-[#222] text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#222] bg-[#111]">
          <button
            onClick={() => setActiveTab('tiers')}
            className={`flex-1 py-2.5 px-4 text-center font-bold text-[11px] border-b-2 transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'tiers'
                ? 'border-[#D4AF37] text-white bg-black/50'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>SUBSCRIPTION TIERS</span>
          </button>
          <button
            onClick={() => setActiveTab('bitget_rebate')}
            className={`flex-1 py-2.5 px-4 text-center font-bold text-[11px] border-b-2 transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'bitget_rebate'
                ? 'border-[#00FF41] text-white bg-black/50'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>BITGET 20% REBATE</span>
          </button>
          <button
            onClick={() => setActiveTab('vip_signals')}
            className={`flex-1 py-2.5 px-4 text-center font-bold text-[11px] border-b-2 transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'vip_signals'
                ? 'border-[#00F0FF] text-white bg-black/50'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Send className="w-3.5 h-3.5 text-[#00F0FF]" />
            <span>VIP SIGNALS RADAR</span>
          </button>
        </div>

        {/* Toast Notification */}
        {successToast && (
          <div className="m-3 p-2 bg-[#00FF41]/20 border border-[#00FF41] text-[#00FF41] text-xs flex items-center space-x-2 animate-pulse">
            <Check className="w-4 h-4" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="p-4 space-y-4">
          {activeTab === 'tiers' && (
            <div className="space-y-4">
              {/* Daily Quota Notice */}
              <div className="p-3 bg-[#141414] border border-[#262626] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] text-gray-400 uppercase block">Active Account Tier:</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-white text-sm">
                      {SUBSCRIPTION_TIERS[currentTier].name}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                      {SUBSCRIPTION_TIERS[currentTier].badge}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <span className="text-[10px] text-gray-400 uppercase block">Scans Today:</span>
                    <span className="font-bold text-white">
                      {usage.isUnlimited ? 'UNLIMITED' : `${usage.used} / ${usage.limit}`}
                    </span>
                  </div>
                  {!usage.isUnlimited && (
                    <div className="w-24 bg-[#222] h-2">
                      <div
                        className={`h-full ${usage.remaining === 0 ? 'bg-red-500' : 'bg-[#00FF41]'}`}
                        style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Billing Toggle */}
                <div className="flex items-center space-x-2 bg-black border border-[#333] p-1">
                  <button
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-2 py-0.5 text-[10px] font-bold ${
                      billingCycle === 'monthly' ? 'bg-[#222] text-white' : 'text-gray-400'
                    }`}
                  >
                    MONTHLY
                  </button>
                  <button
                    onClick={() => setBillingCycle('annual')}
                    className={`px-2 py-0.5 text-[10px] font-bold flex items-center space-x-1 ${
                      billingCycle === 'annual' ? 'bg-[#D4AF37] text-black' : 'text-gray-400'
                    }`}
                  >
                    <span>ANNUAL</span>
                    <span className="text-[8px] bg-black text-[#D4AF37] px-1 py-0.2">SAVE 17%</span>
                  </button>
                </div>
              </div>

              {/* Tier Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(Object.keys(SUBSCRIPTION_TIERS) as SubscriptionTierId[]).map((tierId) => {
                  const tier = SUBSCRIPTION_TIERS[tierId];
                  const isCurrent = currentTier === tierId;
                  const price = billingCycle === 'annual' 
                    ? Math.round(tier.priceAnnualUsd / 12) 
                    : tier.priceMonthlyUsd;

                  return (
                    <div
                      key={tierId}
                      className={`p-4 border flex flex-col justify-between transition-all ${
                        tier.highlight
                          ? 'border-[#D4AF37] bg-gradient-to-b from-[#18150a] to-[#0d0d0d]'
                          : isCurrent
                          ? 'border-[#00FF41] bg-[#111]'
                          : 'border-[#222] bg-[#0d0d0d] hover:border-[#333]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold text-[#D4AF37] uppercase">
                            {tier.badge}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/40 text-[9px] font-bold">
                              ACTIVE
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-white mb-1">{tier.name}</h3>
                        <p className="text-[10px] text-gray-400 mb-3 leading-relaxed">
                          {tier.tagline}
                        </p>

                        {/* Price */}
                        <div className="mb-4 pb-3 border-b border-[#222]">
                          <div className="flex items-baseline space-x-1">
                            <span className="text-2xl font-bold text-white">${price}</span>
                            <span className="text-[10px] text-gray-400">/ month</span>
                          </div>
                          {billingCycle === 'annual' && tier.priceAnnualUsd > 0 && (
                            <span className="text-[9px] text-[#00FF41]">
                              Billed ${tier.priceAnnualUsd}/yr
                            </span>
                          )}
                        </div>

                        {/* Feature List */}
                        <ul className="space-y-2 mb-4">
                          {tier.features.map((feat, idx) => (
                            <li key={idx} className="flex items-start space-x-2 text-[10px]">
                              {feat.included ? (
                                <Check className="w-3.5 h-3.5 text-[#00FF41] shrink-0 mt-0.5" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-gray-600 shrink-0 mt-0.5" />
                              )}
                              <span className={feat.included ? 'text-gray-200' : 'text-gray-600'}>
                                {feat.name}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* CTA */}
                      <button
                        onClick={() => handleSelectTier(tierId)}
                        disabled={isCurrent}
                        className={`w-full py-2 px-3 font-bold text-[11px] transition-all flex items-center justify-center space-x-1 ${
                          isCurrent
                            ? 'bg-[#1a1a1a] text-gray-500 border border-[#333] cursor-default'
                            : tier.highlight
                            ? 'bg-[#D4AF37] hover:bg-[#c29e2f] text-black font-bold shadow-md'
                            : 'bg-[#181818] hover:bg-[#252525] text-white border border-[#333]'
                        }`}
                      >
                        {isCurrent ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>CURRENT PLAN</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{tier.ctaText}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'bitget_rebate' && (
            <div className="space-y-4">
              <div className="p-4 bg-gradient-to-r from-[#003820] to-[#0A1A10] border border-[#00FF41]/40 space-y-3">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5 text-[#00FF41]" />
                  <h3 className="text-sm font-bold text-white uppercase">
                    Official Bitget Partner Tier: 20% Lifetime Fee Rebate
                  </h3>
                </div>
                <p className="text-[11px] text-gray-300 leading-relaxed">
                  Trading through Golden Germ Hunter is integrated with Bitget V2. By opening your account with our VIP partner code, you receive a permanent 20% discount on spot trading fees and help fund ongoing autonomous smart-contract auditing infrastructure.
                </p>

                <div className="p-3 bg-black/60 border border-[#00FF41]/30 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[9px] text-gray-400 block uppercase">Exclusive Referral Code</span>
                    <span className="text-lg font-bold text-[#00FF41] tracking-wider">
                      {AFFILIATE_CONFIG.bitget.referralCode}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCopyReferral}
                      className="px-3 py-1.5 bg-[#141414] hover:bg-[#222] border border-[#444] text-white text-xs flex items-center space-x-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedCode ? 'COPIED!' : 'COPY CODE'}</span>
                    </button>
                    <a
                      href={AFFILIATE_CONFIG.bitget.referralUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 bg-[#00FF41] hover:bg-[#00cc34] text-black font-bold text-xs flex items-center space-x-1"
                    >
                      <span>SIGN UP ON BITGET</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Benefits Checklist */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-[#121212] border border-[#222]">
                  <ShieldCheck className="w-4 h-4 text-[#00FF41] mb-1.5" />
                  <span className="font-bold text-white block text-[11px]">20% Spot Fee Discount</span>
                  <p className="text-[10px] text-gray-400 mt-1">
                    Applied automatically to every market and limit order executed via this terminal.
                  </p>
                </div>
                <div className="p-3 bg-[#121212] border border-[#222]">
                  <Zap className="w-4 h-4 text-[#D4AF37] mb-1.5" />
                  <span className="font-bold text-white block text-[11px]">Sub-Second V2 API Limits</span>
                  <p className="text-[10px] text-gray-400 mt-1">
                    Higher token bucket capacity (20 req/s) prevents 429 rate limit errors during volatile breakouts.
                  </p>
                </div>
                <div className="p-3 bg-[#121212] border border-[#222]">
                  <Crown className="w-4 h-4 text-[#00F0FF] mb-1.5" />
                  <span className="font-bold text-white block text-[11px]">$1,000 Welcome Pack</span>
                  <p className="text-[10px] text-gray-400 mt-1">
                    New deposits unlock tier-matched trading bonuses and zero-fee vouchers.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vip_signals' && (
            <div className="space-y-4">
              <div className="p-4 bg-gradient-to-r from-[#0d1b2a] to-[#0b0f19] border border-[#00F0FF]/40 space-y-3">
                <div className="flex items-center space-x-2">
                  <Send className="w-5 h-5 text-[#00F0FF]" />
                  <h3 className="text-sm font-bold text-white uppercase">
                    Golden Germ VIP Alpha Broadcast Channel
                  </h3>
                </div>
                <p className="text-[11px] text-gray-300 leading-relaxed">
                  Real-time push notifications delivered directly to your Telegram or Discord when an on-chain token fulfills all 4 institutional criteria: ARRS ≥ 75, GoPlus Honeypot Safe, Volume/Liquidity ratio &gt; 1.5x, and confirmed low whale concentration.
                </p>

                <div className="p-3 bg-black/60 border border-[#00F0FF]/30 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[9px] text-gray-400 block uppercase">Signal Frequency & Quality</span>
                    <span className="text-sm font-bold text-white">~2-5 High-Conviction Calls / Week</span>
                    <span className="text-[9px] text-[#00FF41] block">Filtered by GoPlus Security Shield</span>
                  </div>

                  <a
                    href={AFFILIATE_CONFIG.telegramVipChannel.channelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-[#00F0FF] hover:bg-[#00d0de] text-black font-bold text-xs flex items-center space-x-1.5"
                  >
                    <Send className="w-3.5 h-3.5 fill-current" />
                    <span>JOIN VIP TELEGRAM (${AFFILIATE_CONFIG.telegramVipChannel.priceMonthlyUsd}/MO)</span>
                  </a>
                </div>
              </div>

              {/* Sample Telegram Signal Preview */}
              <div className="p-3 bg-black border border-[#222] font-mono text-[10px] text-gray-300 space-y-1">
                <div className="text-[#00F0FF] font-bold">⚡ [GOLDEN GERM ALPHA SIGNAL #148]</div>
                <div>PAIR: <strong>VIRTUAL/USDT</strong> (Base Chain)</div>
                <div>ARRS SCORE: <strong className="text-[#00FF41]">88/100</strong> (Asymmetric Growth Candidate)</div>
                <div>GOPLUS AUDIT: <strong>CLEAN</strong> (0% Buy/Sell Tax, Renounced, Open-Source)</div>
                <div>LIQUIDITY: $8.4M | 24H VOLUME: $34.2M (4.07x Turnover)</div>
                <div>EXECUTION LINK: Bitget Spot Terminal (1-Click Buy Ready)</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-black border-t border-[#222] flex items-center justify-between text-[10px] text-gray-400">
          <div className="flex items-center space-x-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />
            <span>Zero Lock-in. Cancel anytime. All API keys remain isolated in client-side WebCrypto vault.</span>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-[#1a1a1a] hover:bg-[#252525] text-white border border-[#333]"
          >
            CLOSE
          </button>
        </div>

      </div>
    </div>
  );
};
