// src/utils/killSwitch.ts
/**
 * Emergency Kill Switch for Golden Germ Hunter v3.4
 * Enforces immediate local halt AND persists per-user Kill Switch state to
 * Firestore (users/{uid}/risk_controls/state) via the authenticated /api/risk/controls endpoint
 * so server-side Bitget execution routes enforce the halt across devices and reloads.
 */

import {
  auth,
  fetchUserRiskControlStateFromFirestore,
  getFirebaseIdToken,
} from '../firebase';

type KillSwitchListener = (isActive: boolean, reason?: string) => void;

let isActive = false;
let killReason = '';
let engagedAt: number | null = null;
let serverSynced = false;
const listeners = new Set<KillSwitchListener>();

try {
  const stored = localStorage.getItem('ggh_kill_switch_active');
  if (stored === 'true') {
    isActive = true;
    killReason = localStorage.getItem('ggh_kill_switch_reason') || 'Manual user engagement';
    engagedAt = parseInt(localStorage.getItem('ggh_kill_switch_timestamp') || '0', 10) || Date.now();
  }
} catch {
  // Non-browser environment
}

function notifyAll() {
  listeners.forEach((listener) => {
    try {
      listener(isActive, killReason);
    } catch (err) {
      console.error('Error in kill switch listener:', err);
    }
  });
}

async function persistKillSwitchToServer(engaged: boolean, reason: string): Promise<boolean> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    serverSynced = false;
    return false;
  }
  try {
    const res = await fetch('/api/risk/controls', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        killSwitchEngaged: engaged,
        killSwitchReason: reason,
      }),
    });
    serverSynced = res.ok;
    return res.ok;
  } catch {
    serverSynced = false;
    return false;
  }
}

export const killSwitch = {
  isEngaged(): boolean {
    return isActive;
  },

  isServerSynced(): boolean {
    return serverSynced;
  },

  getReason(): string {
    return killReason;
  },

  getEngagedAt(): number | null {
    return engagedAt;
  },

  async syncFromServer(): Promise<boolean> {
    const user = auth.currentUser;
    if (!user) return false;

    const idToken = await getFirebaseIdToken();
    if (idToken) {
      try {
        const res = await fetch('/api/risk/controls', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.state) {
            isActive = Boolean(data.state.killSwitchEngaged);
            killReason = String(data.state.killSwitchReason || '');
            engagedAt = isActive ? Date.parse(data.state.updatedAt || '') || Date.now() : null;
            serverSynced = true;
            try {
              if (isActive) {
                localStorage.setItem('ggh_kill_switch_active', 'true');
                localStorage.setItem('ggh_kill_switch_reason', killReason);
                localStorage.setItem('ggh_kill_switch_timestamp', String(engagedAt));
              } else {
                localStorage.removeItem('ggh_kill_switch_active');
                localStorage.removeItem('ggh_kill_switch_reason');
                localStorage.removeItem('ggh_kill_switch_timestamp');
              }
            } catch {}
            notifyAll();
            return true;
          }
        }
      } catch {
        // Fall through to direct Firestore read
      }
    }

    const fsState = await fetchUserRiskControlStateFromFirestore(user.uid);
    if (fsState) {
      isActive = Boolean(fsState.killSwitchEngaged);
      killReason = fsState.killSwitchReason || '';
      engagedAt = isActive ? Date.parse(fsState.updatedAt || '') || Date.now() : null;
      serverSynced = true;
      notifyAll();
      return true;
    }
    return false;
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
    notifyAll();
    void persistKillSwitchToServer(true, reason);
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
    notifyAll();
    void persistKillSwitchToServer(false, '');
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
  },
};
