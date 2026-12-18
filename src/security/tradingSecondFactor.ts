/**
 * Second factor for live trading.
 *
 * Trading needs two things: the user has enrolled an authenticator app, and they have passed a
 * code check within the last STEP_UP_TTL_MS. Automatic trading places orders without a prompt, so
 * the code is checked once per window rather than once per order. Every check fails closed.
 *
 * Grants live in process memory. A restart clears them, so the user must re-verify. This is
 * deliberate: a grant never outlives the process that issued it.
 */
import type { TotpServiceDeps } from './totpService';

export const STEP_UP_TTL_MS = 15 * 60 * 1000;

export class StepUpGrants {
  private readonly expiry = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now, private readonly ttlMs = STEP_UP_TTL_MS) {}

  grant(uid: string): void {
    this.expiry.set(uid, this.now() + this.ttlMs);
  }

  isGranted(uid: string): boolean {
    const until = this.expiry.get(uid);
    if (until === undefined) return false;
    if (this.now() >= until) {
      this.expiry.delete(uid);
      return false;
    }
    return true;
  }

  revoke(uid: string): void {
    this.expiry.delete(uid);
  }
}

export type TradingSecondFactorResult =
  | { ok: true }
  | { ok: false; status: number; reason: 'TWO_FACTOR_NOT_CONFIGURED' | 'TWO_FACTOR_NOT_ENROLLED' | 'TWO_FACTOR_STEP_UP_REQUIRED' };

export async function checkTradingSecondFactor(
  getService: () => Promise<TotpServiceDeps | null>,
  grants: StepUpGrants,
  uid: string,
): Promise<TradingSecondFactorResult> {
  const svc = await getService();
  if (!svc) return { ok: false, status: 503, reason: 'TWO_FACTOR_NOT_CONFIGURED' };
  const record = await svc.store.getTotp(uid);
  if (!record || record.status !== 'ENABLED') return { ok: false, status: 403, reason: 'TWO_FACTOR_NOT_ENROLLED' };
  if (!grants.isGranted(uid)) return { ok: false, status: 403, reason: 'TWO_FACTOR_STEP_UP_REQUIRED' };
  return { ok: true };
}
