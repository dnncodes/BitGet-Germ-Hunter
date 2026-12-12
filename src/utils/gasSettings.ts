/**
 * Gas Settings & User Threshold Management Service
 * 
 * Senior Digital Product Long-Term Germs Analyst Justification for Default $3.50 USD Threshold:
 * 
 * Quantitative Analysis:
 * 1. Average asymmetric micro/low-cap ("germs") entry ticket size is between $250 and $1,500.
 * 2. An execution cost (Uniswap V2/V3 Router + Token Approvals + Transfer) > $3.50 represents >1.4% instant frictional capital loss on a $250 starter position.
 * 3. On modern Layer-2 rollups (Base, Arbitrum, Optimism with EIP-4844 blobs), standard swap fees are ~$0.01 - $0.08. 
 *    A spike above $3.50 indicates extreme sequencer congestion, fee spikes, or an unintended routing via Ethereum L1 Mainnet.
 * 4. On Ethereum L1, gas < $3.50 occurs during low-gwei windows (8-14 Gwei), which is the mathematically optimal window for long-term spot accumulation.
 * 
 * Qualitative Analysis:
 * - Micro-cap trading requires razor-sharp cost control to prevent portfolio bleed across 10-20 vetted gems.
 * - Alerting the user when gas exceeds $3.50 prevents impulsive FOMO executions during network congestion spikes, preserving capital for optimal entry zones.
 */

export interface GasAlertSettings {
  maxGasFeeUsdThreshold: number; // in USD, default 3.50
  enableGasAlerts: boolean;
  alertSoundEnabled: boolean;
  autoRecommendL2: boolean;
  chainOverrides?: Record<string, number>;
}

export const DEFAULT_GAS_SETTINGS: GasAlertSettings = {
  maxGasFeeUsdThreshold: 3.50, // Long-term germs analyst calibrated default
  enableGasAlerts: true,
  alertSoundEnabled: false,
  autoRecommendL2: true,
  chainOverrides: {}
};

const STORAGE_KEY = 'golden_germ_gas_settings_v1';

type SettingsListener = (settings: GasAlertSettings) => void;

class GasSettingsService {
  private settings: GasAlertSettings = DEFAULT_GAS_SETTINGS;
  private listeners: SettingsListener[] = [];

  constructor() {
    this.loadSettings();
  }

  private loadSettings() {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.settings = {
          ...DEFAULT_GAS_SETTINGS,
          ...parsed,
          maxGasFeeUsdThreshold: typeof parsed.maxGasFeeUsdThreshold === 'number' ? parsed.maxGasFeeUsdThreshold : DEFAULT_GAS_SETTINGS.maxGasFeeUsdThreshold
        };
      }
    } catch (e) {
      console.warn('Failed to parse gas settings from localStorage:', e);
      this.settings = DEFAULT_GAS_SETTINGS;
    }
  }

  public getSettings(): GasAlertSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<GasAlertSettings>) {
    this.settings = { ...this.settings, ...partial };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (e) {
        console.warn('Failed to persist gas settings:', e);
      }
    }
    this.notify();
  }

  public resetToAnalystDefault() {
    this.updateSettings(DEFAULT_GAS_SETTINGS);
  }

  public isGasExceeded(feeUsd: number, chain?: string): boolean {
    if (!this.settings.enableGasAlerts) return false;
    let threshold = this.settings.maxGasFeeUsdThreshold;
    if (chain && this.settings.chainOverrides && this.settings.chainOverrides[chain.toLowerCase()]) {
      threshold = this.settings.chainOverrides[chain.toLowerCase()];
    }
    return feeUsd > threshold;
  }

  public subscribe(listener: SettingsListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l(this.getSettings()));
  }
}

export const gasSettingsService = new GasSettingsService();
