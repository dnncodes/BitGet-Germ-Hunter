import { WhaleAlertEvent } from '../types';

type WhaleAlertCallback = (event: WhaleAlertEvent) => void;

class WhaleWatcherService {
  private subscribers: WhaleAlertCallback[] = [];
  private isListening: boolean = false;
  private intervalId: any = null;
  private audioCtx: AudioContext | null = null;
  private trackedAddresses: { address: string; ticker: string; tokenName: string; chain: string }[] = [];
  private alertThresholdUsd: number = 50000;
  private permissionStatus: NotificationPermission = 'default';

  constructor() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.permissionStatus = Notification.permission;
    }
  }

  // Request browser notification permission
  public async requestNotificationPermission(): Promise<NotificationPermission> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.warn('Browser notifications not supported in this environment');
      return 'denied';
    }

    try {
      const permission = await Notification.requestPermission();
      this.permissionStatus = permission;
      return permission;
    } catch (err) {
      console.warn('Error requesting notification permission:', err);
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
    this.alertThresholdUsd = thresholdUsd;
  }

  public getThreshold(): number {
    return this.alertThresholdUsd;
  }

  public registerTrackedTokens(tokens: { address: string; ticker: string; tokenName: string; chain: string }[]) {
    this.trackedAddresses = tokens;
  }

  public subscribe(callback: WhaleAlertCallback): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter((cb) => cb !== callback);
    };
  }

  // Play subtle high-frequency cyber ping for whale alert
  private playWhaleAudioPing() {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }

      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.audioCtx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1760, this.audioCtx.currentTime + 0.15); // A6

      gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.35);
    } catch (e) {
      // Audio context might be restricted before user interaction
    }
  }

  // Emit a whale buy alert event
  public emitWhaleAlert(event: WhaleAlertEvent) {
    // 1. Play audio
    this.playWhaleAudioPing();

    // 2. Browser push notification
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const title = `🐋 Whale Buy: $${(event.amountUsd).toLocaleString()} on $${event.ticker}!`;
        const options: any = {
          body: `High-volume buy on ${event.chain}: Wallet ${event.wallet} executed $${(event.amountUsd).toLocaleString()} (${event.walletLabel}).`,
          tag: `whale-buy-${event.id}`,
          renotify: true
        };
        new Notification(title, options);
      } catch (err) {
        console.warn('Push notification delivery failed:', err);
      }
    }

    // 3. Dispatch to all active in-app subscribers (toasts, UI logs)
    this.subscribers.forEach((cb) => cb(event));
  }

  // Trigger test alert for testing notification pipeline
  public triggerTestWhaleAlert(ticker = 'VIRTUAL', amountUsd = 78500) {
    const token = this.trackedAddresses.find((t) => t.ticker === ticker) || {
      address: '0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b',
      ticker,
      tokenName: 'Virtual Protocol',
      chain: 'Base'
    };

    const mockEvent: WhaleAlertEvent = {
      id: `test-whale-${Date.now()}`,
      contractAddress: token.address,
      ticker: token.ticker,
      tokenName: token.tokenName,
      chain: token.chain,
      amountUsd,
      tokensAmount: Math.round(amountUsd / 1.15),
      wallet: '0x3f8a...9c12',
      walletLabel: 'Wintermute Smart Money Liquidity Desk',
      txHash: '0x8892...1102',
      timestamp: Date.now(),
      type: 'BUY'
    };

    this.emitWhaleAlert(mockEvent);
    return mockEvent;
  }

  // Start background whale watcher simulation
  public startWatcher() {
    if (this.isListening) return;
    this.isListening = true;

    // Run simulated periodic checks every 45-75 seconds for natural activity
    const scheduleNext = () => {
      const delay = Math.floor(Math.random() * 30000) + 45000;
      this.intervalId = setTimeout(() => {
        if (!this.isListening) return;
        this.checkSimulatedWhaleTrade();
        scheduleNext();
      }, delay);
    };

    scheduleNext();
  }

  public stopWatcher() {
    this.isListening = false;
    if (this.intervalId) {
      clearTimeout(this.intervalId);
      this.intervalId = null;
    }
  }

  private checkSimulatedWhaleTrade() {
    if (this.trackedAddresses.length === 0) return;

    // Pick random token from active Golden Germs
    const randomToken = this.trackedAddresses[Math.floor(Math.random() * this.trackedAddresses.length)];
    
    // Generate trade size ($52k to $145k)
    const amountUsd = Math.round(52000 + Math.random() * 95000);

    if (amountUsd >= this.alertThresholdUsd) {
      const walletHex = `0x${Math.random().toString(16).slice(2, 6)}...${Math.random().toString(16).slice(2, 6)}`;
      const labels = [
        'Wintermute Strategic Liquidity Desk',
        'Nansen Tier-1 Smart Money Accumulator',
        'Top 50 DEX Inflow Whale Wallet',
        'DeFi Escrow Institutional Vault'
      ];

      const event: WhaleAlertEvent = {
        id: `whale-event-${Date.now()}`,
        contractAddress: randomToken.address,
        ticker: randomToken.ticker,
        tokenName: randomToken.tokenName,
        chain: randomToken.chain,
        amountUsd,
        tokensAmount: Math.round(amountUsd / 2.5),
        wallet: walletHex,
        walletLabel: labels[Math.floor(Math.random() * labels.length)],
        txHash: `0x${Math.random().toString(16).slice(2, 10)}`,
        timestamp: Date.now(),
        type: 'BUY'
      };

      this.emitWhaleAlert(event);
    }
  }
}

export const whaleWatcher = new WhaleWatcherService();
