/**
 * Monetization & Subscription Tiers Configuration
 * Golden Germ Hunter v3.2
 *
 * Defines the three tiers (Free, Pro, Institutional), affiliate rebate channels,
 * and exports utilities to check and enforce scan quotas against the current
 * user's subscription tier stored in Firebase Firestore.
 */

import {
  auth,
  fetchUserProfileFromFirestore,
  incrementUserScanCount,
  updateUserTierInFirestore,
} from '../firebase';

export type Tier = 'free' | 'pro' | 'institutional';
export type SubscriptionTierId = Tier;

export interface TierFeature {
  name: string;
  included: boolean;
  tooltip?: string;
}

export interface SubscriptionTier {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  priceMonthlyUsd: number;
  priceAnnualUsd: number;
  badge: string;
  scanLimitPerDay: number; // -1 for unlimited
  features: TierFeature[];
  highlight?: boolean;
  ctaText: string;
}

/**
 * Standard Monetization Config containing tiers, referral links, and premium alerts
 */
export const MONETIZATION_CONFIG = {
  tiers: {
    free: {
      id: 'free' as Tier,
      name: 'Free',
      priceMonthly: 0,
      features: [
        '10 scans/day',
        'Basic ARRS score',
        'No execution',
        'Community support',
      ],
      limits: {
        scansPerDay: 10,
        maxWatchlists: 1,
        pnlExport: false,
        realTimeAlerts: false,
      },
    },
    pro: {
      id: 'pro' as Tier,
      name: 'Pro',
      priceMonthly: 29,
      features: [
        'Unlimited scans',
        'Real-time alerts',
        'Bitget execution',
        'PnL export (CSV)',
        'Priority support',
      ],
      limits: {
        scansPerDay: Infinity,
        maxWatchlists: 10,
        pnlExport: true,
        realTimeAlerts: true,
      },
    },
    institutional: {
      id: 'institutional' as Tier,
      name: 'Institutional',
      priceMonthly: 299,
      features: [
        'Everything in Pro',
        'Team seats (up to 5)',
        'Shared watchlists',
        'SLA (99.9% uptime)',
        'Dedicated support',
      ],
      limits: {
        scansPerDay: Infinity,
        maxWatchlists: Infinity,
        pnlExport: true,
        realTimeAlerts: true,
      },
    },
  } as Record<Tier, any>,

  referrals: {
    bitget: {
      enabled: true,
      url: 'https://partner.bitget.com/bg/GoldenGermHunter',
      description: 'Sign up on Bitget and get 20% spot trading fee discounts + VIP limits.',
      commission: 'Up to 50% of trading fees',
    },
    dropstab: {
      enabled: true,
      url: 'https://dropstab.com',
      description: 'Token unlock and vesting schedule intelligence partner.',
    },
  },

  premiumSignals: {
    enabled: true,
    telegramChannel: 'https://t.me/GoldenGermHunterVIP',
    discordServer: 'https://discord.gg/GoldenGermHunter',
    priceMonthly: 49,
    description: 'High-ARRS token alerts delivered in real-time.',
  },
};

export const SUBSCRIPTION_TIERS: Record<SubscriptionTierId, SubscriptionTier> = {
  free: {
    id: 'free',
    name: 'Explorer Tier',
    tagline: 'Essential on-chain radar for retail researchers',
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    badge: 'FREE FOREVER',
    scanLimitPerDay: 10,
    features: [
      { name: '10 AI scans / 24h cycle', included: true },
      { name: 'Basic ARRS scoring (Liquidity & Unlock)', included: true },
      { name: 'DexScreener live price quotes', included: true },
      { name: 'GoPlus Honeypot & Tax detection', included: true },
      { name: '1-Click Bitget Execution Terminal', included: false, tooltip: 'Requires Pro to execute automated orders' },
      { name: 'Automated Trailing Stop Engine', included: false, tooltip: 'Requires Pro for live high-water ratchet' },
      { name: 'CSV PnL & Trade Tax Export', included: false, tooltip: 'Requires Pro to export audited trade logs' },
      { name: 'VIP Discord / Telegram Signal Webhooks', included: false }
    ],
    ctaText: 'Current Plan'
  },
  pro: {
    id: 'pro',
    name: 'Pro Trader',
    tagline: 'Automated execution, real-time alerts & high-conviction sniper',
    priceMonthlyUsd: 29,
    priceAnnualUsd: 290,
    badge: 'MOST POPULAR',
    scanLimitPerDay: -1, // Unlimited
    highlight: true,
    features: [
      { name: 'Unlimited real-time AI scans', included: true },
      { name: 'Institutional ARRS breakdown & weights', included: true },
      { name: '1-Click Bitget Spot Snipe integration', included: true },
      { name: 'Automated Trailing Stop Engine (Ratchet)', included: true },
      { name: 'CSV PnL Export for tax reporting', included: true },
      { name: 'Emergency Kill Switch & Rate Limit HUD', included: true },
      { name: 'Sub-minute RPC fallback & cache bypass', included: true },
      { name: 'VIP Golden Germ Telegram Radar Bot', included: true }
    ],
    ctaText: 'Upgrade to Pro ($29/mo)'
  },
  institutional: {
    id: 'institutional',
    name: 'Institutional Desk',
    tagline: 'Dedicated multi-seat execution desk with bespoke SLA & webhooks',
    priceMonthlyUsd: 299,
    priceAnnualUsd: 2990,
    badge: 'FAMILY OFFICE / DESK',
    scanLimitPerDay: -1,
    features: [
      { name: 'Unlimited scans with dedicated proxy cluster', included: true },
      { name: 'Multi-seat Bitget sub-account routing', included: true },
      { name: 'Shared cloud Firebase Firestore watchlists with security rules', included: true },
      { name: 'Custom Telegram / Slack webhook triggers', included: true },
      { name: '99.9% uptime SLA & priority RPC routing', included: true },
      { name: 'Direct engineering support channel', included: true }
    ],
    ctaText: 'Contact Desk ($299/mo)'
  }
};

export const AFFILIATE_CONFIG = {
  bitget: {
    name: 'Bitget VIP Institutional Partner',
    referralCode: 'GOLDENGEM',
    referralUrl: 'https://partner.bitget.com/bg/GoldenGermHunter',
    discountPct: 20,
    rebateTier: 'Up to $1,000 Welcome Bonus & 20% Fee Rebate',
    description: 'Use the official terminal referral link to unlock a lifetime 20% spot trading fee discount and qualify for VIP API rate limits.'
  },
  dropstab: {
    name: 'Dropstab Tokenomics & Unlock Intelligence',
    referralUrl: 'https://dropstab.com',
    description: 'Deep-dive on vesting schedules and cliffs.'
  },
  messari: {
    name: 'Messari Enterprise Research',
    referralUrl: 'https://messari.io',
    description: 'Institutional qualitative governance and tokenomics.'
  },
  telegramVipChannel: {
    name: 'Golden Germ VIP Alpha Broadcast',
    channelUrl: 'https://t.me/GoldenGermHunterVIP',
    priceMonthlyUsd: 49,
    description: 'Instant mobile alerts whenever an on-chain candidate reaches ARRS ≥ 75 with 100% verified GoPlus honeypot score.'
  }
};

// Scan Quota Management Constants & Helpers
const SCAN_TRACKER_STORAGE_KEY = 'ggh_scan_quota_v1';
const USER_TIER_STORAGE_KEY = 'ggh_user_tier_v1';

interface ScanTrackerData {
  count: number;
  cycleDate: string; // YYYY-MM-DD
}

function getTodayString(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export interface ScanQuotaResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  used: number;
  tier: Tier;
  isUnlimited: boolean;
  message?: string;
}

function mapFirestoreTierToSubscriptionTier(
  firestoreTier?: 'FREE' | 'PRO' | 'ELITE'
): Tier {
  if (firestoreTier === 'ELITE') return 'institutional';
  if (firestoreTier === 'PRO') return 'pro';
  return 'free';
}

function mapSubscriptionTierToFirestoreTier(
  tier: SubscriptionTierId
): 'FREE' | 'PRO' | 'ELITE' {
  if (tier === 'institutional') return 'ELITE';
  if (tier === 'pro') return 'PRO';
  return 'FREE';
}

/**
 * Checks scan quotas against the current user's subscription tier stored in Firebase Firestore.
 * Falls back to local browser quota state when signed out or offline.
 */
export async function checkScanQuotaAgainstFirestore(userId?: string): Promise<ScanQuotaResult> {
  const effectiveUid = userId || auth.currentUser?.uid;

  if (effectiveUid && auth.currentUser && auth.currentUser.uid === effectiveUid) {
    try {
      const profile = await fetchUserProfileFromFirestore(effectiveUid);
      if (profile) {
        const userTier = mapFirestoreTierToSubscriptionTier(profile.tier);
        const tierConfig = MONETIZATION_CONFIG.tiers[userTier] || MONETIZATION_CONFIG.tiers.free;

        if (userTier === 'pro' || userTier === 'institutional' || tierConfig.limits.scansPerDay === Infinity) {
          return {
            allowed: true,
            remaining: 9999,
            limit: -1,
            used: profile.scanCountToday || 0,
            tier: userTier,
            isUnlimited: true,
          };
        }

        const todayStr = getTodayString();
        const lastResetStr = profile.lastScanReset ? String(profile.lastScanReset).slice(0, 10) : '';
        const isNewDay = todayStr !== lastResetStr;
        const currentCount = isNewDay ? 0 : Number(profile.scanCountToday) || 0;
        const limit = tierConfig.limits.scansPerDay || 10;
        const remaining = Math.max(0, limit - currentCount);
        const allowed = remaining > 0;

        return {
          allowed,
          remaining,
          limit,
          used: currentCount,
          tier: userTier,
          isUnlimited: false,
          message: allowed
            ? `${remaining} of ${limit} scans remaining today`
            : 'Daily scan limit reached. Upgrade to Pro for unlimited scans.',
        };
      }
    } catch (fsErr) {
      console.warn('[Monetization] Firestore quota check fallback to local state:', fsErr);
    }
  }

  const localTier = monetizationService.getActiveTier();
  const localUsage = monetizationService.getScanUsage();
  return {
    allowed: localUsage.isUnlimited || localUsage.remaining > 0,
    remaining: localUsage.remaining,
    limit: localUsage.limit,
    used: localUsage.used,
    tier: localTier,
    isUnlimited: localUsage.isUnlimited,
    message:
      localUsage.isUnlimited || localUsage.remaining > 0
        ? `${localUsage.remaining} of ${localUsage.limit} scans remaining today`
        : 'Daily scan limit reached. Upgrade to Pro for unlimited scans.',
  };
}

/**
 * Shorthand alias for checking scan quotas
 */
export const checkScanQuota = checkScanQuotaAgainstFirestore;

/**
 * Comprehensive client-side monetization service backed by Firebase Firestore with instant local caching
 */
export const monetizationService = {
  getActiveTier(): SubscriptionTierId {
    try {
      const stored = localStorage.getItem(USER_TIER_STORAGE_KEY) as SubscriptionTierId | null;
      if (stored && (stored === 'free' || stored === 'pro' || stored === 'institutional')) {
        return stored;
      }
    } catch {
      // LocalStorage unavailable
    }
    return 'free';
  },

  setActiveTier(tier: SubscriptionTierId): void {
    try {
      localStorage.setItem(USER_TIER_STORAGE_KEY, tier);
      if (auth.currentUser) {
        updateUserTierInFirestore(
          auth.currentUser.uid,
          mapSubscriptionTierToFirestoreTier(tier)
        ).catch(() => {});
      }
    } catch {
      // Ignore
    }
  },

  getScanUsage(): { used: number; limit: number; remaining: number; isUnlimited: boolean } {
    const tierId = this.getActiveTier();
    const tier = SUBSCRIPTION_TIERS[tierId];

    if (tier.scanLimitPerDay === -1) {
      return { used: 0, limit: -1, remaining: 9999, isUnlimited: true };
    }

    try {
      const today = getTodayString();
      const raw = localStorage.getItem(SCAN_TRACKER_STORAGE_KEY);
      let data: ScanTrackerData = { count: 0, cycleDate: today };

      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.cycleDate === today) {
          data = parsed;
        }
      }

      const remaining = Math.max(0, tier.scanLimitPerDay - data.count);
      return {
        used: data.count,
        limit: tier.scanLimitPerDay,
        remaining,
        isUnlimited: false
      };
    } catch {
      return { used: 0, limit: tier.scanLimitPerDay, remaining: tier.scanLimitPerDay, isUnlimited: false };
    }
  },

  recordScan(): boolean {
    const usage = this.getScanUsage();
    if (!usage.isUnlimited && usage.remaining <= 0) {
      return false; // Quota exceeded
    }

    try {
      const today = getTodayString();
      const raw = localStorage.getItem(SCAN_TRACKER_STORAGE_KEY);
      let currentCount = 0;

      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.cycleDate === today) {
          currentCount = parsed.count;
        }
      }

      const updated: ScanTrackerData = {
        count: currentCount + 1,
        cycleDate: today
      };
      localStorage.setItem(SCAN_TRACKER_STORAGE_KEY, JSON.stringify(updated));

      if (auth.currentUser) {
        incrementUserScanCount(auth.currentUser.uid).catch(() => {});
      }

      return true;
    } catch {
      return true;
    }
  },

  resetDailyScansForTesting(): void {
    try {
      localStorage.removeItem(SCAN_TRACKER_STORAGE_KEY);
    } catch {}
  }
};
