// src/utils/whaleWatcher.ts
// Real-event-only audio & browser notification dispatcher for verified DEX flow alerts.
// Zero Math.random() timers, zero fabricated wallet addresses, zero hardcoded VIRTUAL test alerts.

import { WhaleAlertEvent } from '../types';

type WhaleAlertCallback = (event: WhaleAlertEvent) => void;

class WhaleWatcherService {
  private subscribers: WhaleAlertCallback[] = [];
  private isListening = false;
  private audioCtx: AudioContext | null = null;
  private trackedAddresses: { address: string; ticker: string; tokenName: string; chain: string }[] = [];
  private alertThresholdUsd = 100_000;
  private permissionStatus: NotificationPermission = 'default';

  constructor() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.permissionStatus = Notification.permission;
    }
  }

  public async requestNotificationPermission(): Promise<NotificationPermission> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied';
    }
    try {
      const permission = await Notification.requestPermission();
      this.permissionStatus = permission;
      return permission;
    } catch {
      return 'denied';
    }
  }

  public getPermissionStatus(): NotificationPermission {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return this.permissionStatus;
  }

  public setThreshold(thresholdUsd: number) {
    this.alertThresholdUsd = Math.max(0, thresholdUsd);
  }

  public getThreshold(): number {
    return this.alertThresholdUsd;
  }

  public registerTrackedTokens(tokens: { address: string; ticker: string; tokenName: string; chain: string }[]) {
    this.trackedAddresses = tokens;
  }

  public getTrackedTokens() {
    return this.trackedAddresses;
  }

  public subscribe(callback: WhaleAlertCallback): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter((cb) => cb !== callback);
    };
  }

  private playAudioPing() {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtxClass();
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1760, this.audioCtx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.12, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.3);
    } catch {
      // Audio playback blocked before user gesture
    }
  }

  public emitWhaleAlert(event: WhaleAlertEvent) {
    this.playAudioPing();

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const title = `High-Volume DEX Flow: $${event.amountUsd.toLocaleString()} on $${event.ticker}`;
        new Notification(title, {
          body: `${event.chain} pool activity (${event.walletLabel})`,
          tag: `dex-flow-${event.id}`,
        });
      } catch {
        // Ignore notification errors
      }
    }

    this.subscribers.forEach((cb) => cb(event));
  }

  // No-op background synthetic watcher (retained for API compatibility; never generates fake events)
  public startWatcher() {
    this.isListening = true;
  }

  public stopWatcher() {
    this.isListening = false;
  }

  public getIsListening(): boolean {
    return this.isListening;
  }
}

export const whaleWatcher = new WhaleWatcherService();
