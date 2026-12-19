// Audit v3.2 P0-A: one derived auth display state for every Bitget panel.
// The banner and the terminal previously read the sticky `isRealAccount` flag separately, so they
// could show LIVE and DISCONNECTED at once. Both must now render from this function only.

export type AuthDisplayMode = 'LIVE' | 'DISCONNECTED' | 'DEMO';

export interface AuthDisplayInput {
  /** Sticky service flag: a real account was linked at some point this session. */
  isRealAccount: boolean;
  /** Latest diagnostic result. Only 'Protected' proves the live handshake passed. */
  diagnosticStatus: string;
}

export interface AuthDisplayState {
  mode: AuthDisplayMode;
  /** Whether any account balance may be shown. Cached or mock balances are never shown while not LIVE. */
  showBalance: boolean;
  label: string;
}

export function deriveAuthDisplayState(input: AuthDisplayInput): AuthDisplayState {
  if (!input.isRealAccount) {
    return { mode: 'DEMO', showBalance: true, label: 'DEMO SIMULATION (ZERO RISK)' };
  }
  if (input.diagnosticStatus === 'Protected') {
    return { mode: 'LIVE', showBalance: true, label: 'LIVE ACCOUNT LINKED' };
  }
  return { mode: 'DISCONNECTED', showBalance: false, label: 'STATE: DISCONNECTED (HANDSHAKE REQUIRED)' };
}
