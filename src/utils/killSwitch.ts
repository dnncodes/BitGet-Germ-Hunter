// src/utils/killSwitch.ts
/**
 * Emergency Kill Switch for Golden Germ Hunter v3.1
 * Immediately and deterministically halts all execution routes, Bitget trading,
 * automated snipes, and simulated orders across the client.
 */

type KillSwitchListener = (isActive: boolean, reason?: string) => void;

let isActive = false;
let killReason = 'Initial System State';
let engagedAt: number | null = null;
const listeners = new Set<KillSwitchListener>();

// Initialize from localStorage if present
try {
  const stored = localStorage.getItem('ggh_kill_switch_active');
  if (stored === 'true') {
    isActive = true;
    killReason = localStorage.getItem('ggh_kill_switch_reason') || 'Manual user engagement';
    engagedAt = parseInt(localStorage.getItem('ggh_kill_switch_timestamp') || '0', 10) || Date.now();
  }
} catch {
  // Graceful fallback for non-storage environments
}

export const killSwitch = {
  isEngaged(): boolean {
    return isActive;
  },

  getReason(): string {
    return killReason;
  },

  getEngagedAt(): number | null {
    return engagedAt;
  },

  engage(reason = 'Manual emergency stop triggered by operator'): void {
    isActive = true;
    killReason = reason;
    engagedAt = Date.now();
    try {
      localStorage.setItem('ggh_kill_switch_active', 'true');
      localStorage.setItem('ggh_kill_switch_reason', reason);
      localStorage.setItem('ggh_kill_switch_timestamp', engagedAt.toString());
    } catch {}
    listeners.forEach((listener) => {
      try {
        listener(true, reason);
      } catch (err) {
        console.error('Error in kill switch listener:', err);
      }
    });
    console.warn(`🚨 [EMERGENCY KILL SWITCH ENGAGED] All trading routes halted. Reason: ${reason}`);
  },

  disengage(): void {
    isActive = false;
    killReason = '';
    engagedAt = null;
    try {
      localStorage.removeItem('ggh_kill_switch_active');
      localStorage.removeItem('ggh_kill_switch_reason');
      localStorage.removeItem('ggh_kill_switch_timestamp');
    } catch {}
    listeners.forEach((listener) => {
      try {
        listener(false);
      } catch (err) {
        console.error('Error in kill switch listener:', err);
      }
    });
    console.info('🛡️ [KILL SWITCH DISENGAGED] Trading and execution routes restored.');
  },

  subscribe(listener: KillSwitchListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  assertTradingAllowed(): void {
    if (isActive) {
      throw new Error(`Execution aborted: Emergency Kill Switch is ACTIVE. ${killReason}`);
    }
  }
};
