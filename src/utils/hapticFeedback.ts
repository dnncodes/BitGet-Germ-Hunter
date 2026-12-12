// Terminal Visual & Acoustic Haptic Feedback Engine
// Provides tactile micro-interactions, phosphor screen flashes, and Web Audio synthesized terminal blips

export type HapticAudioType = 'click' | 'success' | 'alert' | 'error' | 'fail' | 'scan' | 'keystroke' | 'gold';
export type HapticVisualType = 'success' | 'error' | 'fail' | 'scan' | 'alert' | 'gold';

class HapticFeedbackService {
  private audioCtx: AudioContext | null = null;
  private soundEnabled: boolean = true;

  constructor() {
    try {
      const saved = localStorage.getItem('golden_germs_sound_fx');
      if (saved !== null) {
        this.soundEnabled = JSON.parse(saved);
      }
    } catch (e) {
      this.soundEnabled = true;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public toggleSound(): boolean {
    this.soundEnabled = !this.soundEnabled;
    try {
      localStorage.setItem('golden_germs_sound_fx', JSON.stringify(this.soundEnabled));
    } catch (e) {}
    if (this.soundEnabled) {
      this.playTerminalBlip('click');
    }
    return this.soundEnabled;
  }

  // Synthesized mechanical terminal acoustic feedback (pure Web Audio API, no external files)
  public playTerminalBlip(type: HapticAudioType = 'click') {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      const normType = type === 'fail' ? 'error' : type === 'gold' ? 'alert' : type;

      if (normType === 'click') {
        // High-tech crisp mechanical key click
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + 0.03);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.start(now);
        osc.stop(now + 0.03);
      } else if (normType === 'keystroke') {
        // Subtle typewriter character click
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2400 + Math.random() * 400, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.015);
        gain.gain.setValueAtTime(0.015, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        osc.start(now);
        osc.stop(now + 0.015);
      } else if (normType === 'scan') {
        // Sonar ping frequency sweep
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (normType === 'success') {
        // Double electronic chime for order fill & positive scan
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1320, now + 0.08);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (normType === 'alert') {
        // Dual-tone urgent threshold pulse
        osc.type = 'square';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.setValueAtTime(1400, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (normType === 'error') {
        // Low rejection buzz
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(110, now + 0.09);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    } catch (e) {
      // Audio context may be blocked by browser policy until first gesture
    }
  }

  // Trigger DOM visual flash on a specific element ID or whole screen
  public triggerVisualFlash(elementIdOrClass?: string, type: HapticVisualType = 'success') {
    if (typeof document === 'undefined') return;

    this.playTerminalBlip(type as HapticAudioType);

    if (elementIdOrClass) {
      const el = document.getElementById(elementIdOrClass) || document.querySelector(elementIdOrClass);
      if (el) {
        const flashClass = (type === 'success') ? 'haptic-flash-green' :
                           (type === 'error' || type === 'fail') ? 'haptic-flash-red' :
                           (type === 'alert' || type === 'gold') ? 'haptic-flash-gold' : 'haptic-flash-scan';
        el.classList.add(flashClass);
        setTimeout(() => {
          el.classList.remove(flashClass);
        }, 450);
      }
    }
  }
}

export const haptic = new HapticFeedbackService();
