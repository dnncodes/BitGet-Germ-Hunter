// Background Price Alert Monitor & Threshold Surveillance Engine

import { haptic } from './hapticFeedback';

export interface PriceAlertItem {
  id: string;
  tokenTicker: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
  label: string;
  createdAt: number;
  enabled: boolean;
  triggered?: boolean;
  triggeredAt?: number;
  triggeredPrice?: number;
}

export interface TriggeredAlertEvent {
  alert: PriceAlertItem;
  currentPrice: number;
  timestamp: number;
  dismissed?: boolean;
}

const STORAGE_KEY = 'golden_germs_price_alerts_v2';

class PriceAlertService {
  private alerts: PriceAlertItem[] = [];
  private listeners: Array<() => void> = [];
  private activeTriggeredEvents: TriggeredAlertEvent[] = [];
  private backgroundIntervalId: any = null;

  constructor() {
    this.loadAlerts();
    if (typeof window !== 'undefined') {
      // Start background price monitoring interval (every 4 seconds)
      this.backgroundIntervalId = setInterval(() => {
        this.runBackgroundEvaluation();
      }, 4000);
    }
  }

  private loadAlerts() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        this.alerts = JSON.parse(saved);
      } else {
        // Pre-populate with realistic default targets for top Golden Germs
        this.alerts = [
          {
            id: 'alert-init-virtual-1',
            tokenTicker: 'VIRTUAL',
            targetPrice: 1.85,
            condition: 'ABOVE',
            label: 'Resistance Breakout Surge ($1.85)',
            createdAt: Date.now() - 3600000,
            enabled: true
          },
          {
            id: 'alert-init-degen-1',
            tokenTicker: 'DEGEN',
            targetPrice: 0.012,
            condition: 'ABOVE',
            label: 'Base Summer Target (+42%)',
            createdAt: Date.now() - 7200000,
            enabled: true
          },
          {
            id: 'alert-init-prime-1',
            tokenTicker: 'PRIME',
            targetPrice: 7.20,
            condition: 'BELOW',
            label: 'Support Test Re-entry Zone ($7.20)',
            createdAt: Date.now() - 10800000,
            enabled: true
          }
        ];
        this.saveAlerts();
      }
    } catch (e) {
      console.error('Failed to load price alerts:', e);
    }
  }

  private saveAlerts() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.alerts));
    } catch (e) {
      console.error('Failed to save price alerts:', e);
    }
  }

  public getAllAlerts(): PriceAlertItem[] {
    return [...this.alerts];
  }

  public getAlertsForToken(ticker: string): PriceAlertItem[] {
    const norm = ticker.toUpperCase().replace('$', '');
    return this.alerts.filter(a => a.tokenTicker.toUpperCase() === norm);
  }

  public getActiveCountForToken(ticker: string): number {
    const norm = ticker.toUpperCase().replace('$', '');
    return this.alerts.filter(a => a.tokenTicker.toUpperCase() === norm && a.enabled && !a.triggered).length;
  }

  public getTriggeredForToken(ticker: string): PriceAlertItem[] {
    const norm = ticker.toUpperCase().replace('$', '');
    return this.alerts.filter(a => a.tokenTicker.toUpperCase() === norm && a.triggered);
  }

  public addAlert(alert: Omit<PriceAlertItem, 'id' | 'createdAt'>): PriceAlertItem {
    const newItem: PriceAlertItem = {
      ...alert,
      tokenTicker: alert.tokenTicker.toUpperCase().replace('$', ''),
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      enabled: true
    };
    this.alerts = [newItem, ...this.alerts];
    this.saveAlerts();
    this.notify();
    haptic.playTerminalBlip('click');
    return newItem;
  }

  public toggleAlert(id: string): void {
    this.alerts = this.alerts.map(a => {
      if (a.id === id) {
        return { ...a, enabled: !a.enabled, triggered: false };
      }
      return a;
    });
    this.saveAlerts();
    this.notify();
  }

  public deleteAlert(id: string): void {
    this.alerts = this.alerts.filter(a => a.id !== id);
    this.activeTriggeredEvents = this.activeTriggeredEvents.filter(e => e.alert.id !== id);
    this.saveAlerts();
    this.notify();
    haptic.playTerminalBlip('click');
  }

  public resetTriggered(id: string): void {
    this.alerts = this.alerts.map(a => {
      if (a.id === id) {
        return { ...a, triggered: false, triggeredAt: undefined, triggeredPrice: undefined };
      }
      return a;
    });
    this.activeTriggeredEvents = this.activeTriggeredEvents.filter(e => e.alert.id !== id);
    this.saveAlerts();
    this.notify();
  }

  // Evaluate price updates and trigger visual pulses
  public evaluatePrice(ticker: string, currentPrice: number): TriggeredAlertEvent[] {
    if (!currentPrice || isNaN(currentPrice) || currentPrice <= 0) return [];
    const norm = ticker.toUpperCase().replace('$', '');
    const newlyTriggered: TriggeredAlertEvent[] = [];

    this.alerts = this.alerts.map(alert => {
      if (alert.tokenTicker.toUpperCase() !== norm) return alert;
      if (!alert.enabled || alert.triggered) return alert;

      const conditionMet = 
        (alert.condition === 'ABOVE' && currentPrice >= alert.targetPrice) ||
        (alert.condition === 'BELOW' && currentPrice <= alert.targetPrice);

      if (conditionMet) {
        const event: TriggeredAlertEvent = {
          alert: { ...alert, triggered: true, triggeredAt: Date.now(), triggeredPrice: currentPrice },
          currentPrice,
          timestamp: Date.now()
        };
        newlyTriggered.push(event);

        return {
          ...alert,
          triggered: true,
          triggeredAt: Date.now(),
          triggeredPrice: currentPrice
        };
      }
      return alert;
    });

    if (newlyTriggered.length > 0) {
      this.saveAlerts();
      this.activeTriggeredEvents = [...newlyTriggered, ...this.activeTriggeredEvents];
      
      // Trigger tactile audio & visual haptic pulse
      haptic.triggerVisualFlash(`card-${norm}`, 'alert');
      haptic.playTerminalBlip('alert');
      this.notify();
    }

    return newlyTriggered;
  }

  // Force-test trigger an alert for demo & visual validation
  public simulateTrigger(alertId: string, customPrice?: number): void {
    const alert = this.alerts.find(a => a.id === alertId);
    if (!alert) return;

    const simPrice = customPrice || (alert.condition === 'ABOVE' ? alert.targetPrice * 1.02 : alert.targetPrice * 0.98);
    const updatedAlert: PriceAlertItem = {
      ...alert,
      triggered: true,
      triggeredAt: Date.now(),
      triggeredPrice: Number(simPrice.toFixed(4))
    };

    this.alerts = this.alerts.map(a => a.id === alertId ? updatedAlert : a);
    this.saveAlerts();

    const event: TriggeredAlertEvent = {
      alert: updatedAlert,
      currentPrice: Number(simPrice.toFixed(4)),
      timestamp: Date.now()
    };

    this.activeTriggeredEvents = [event, ...this.activeTriggeredEvents.filter(e => e.alert.id !== alertId)];
    
    haptic.triggerVisualFlash(`card-${alert.tokenTicker}`, 'alert');
    haptic.playTerminalBlip('alert');
    this.notify();
  }

  public getActiveTriggeredEvents(): TriggeredAlertEvent[] {
    return this.activeTriggeredEvents.filter(e => !e.dismissed);
  }

  public dismissNotification(alertId: string): void {
    this.activeTriggeredEvents = this.activeTriggeredEvents.map(e => {
      if (e.alert.id === alertId) {
        return { ...e, dismissed: true };
      }
      return e;
    });
    this.notify();
  }

  public dismissAllNotifications(): void {
    this.activeTriggeredEvents = [];
    this.notify();
  }

  private runBackgroundEvaluation() {
    // Read cached or window gem prices if available
    try {
      const savedGems = localStorage.getItem('cached_golden_germs');
      if (savedGems) {
        const gems = JSON.parse(savedGems);
        if (Array.isArray(gems)) {
          gems.forEach(g => {
            if (g.ticker && g.current_price) {
              this.evaluatePrice(g.ticker, g.current_price);
            }
          });
        }
      }
    } catch (e) {}
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(cb => {
      try {
        cb();
      } catch (err) {
        console.error(err);
      }
    });
  }
}

export const priceAlertService = new PriceAlertService();
