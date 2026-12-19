// Audit v3.2 P0-C: exponential backoff for diagnostic handshakes while disconnected.
// Without this, a missing credential re-ran the diagnostic and logged [DIAGNOSTIC SUSPENDED]
// every ping (about every 10-20 seconds) with no end.

export const DIAGNOSTIC_BACKOFF_BASE_MS = 10_000;
export const DIAGNOSTIC_BACKOFF_CAP_MS = 5 * 60_000;

export class DiagnosticBackoff {
  private failures = 0;
  private nextAllowedAt = 0;

  constructor(private readonly now: () => number = Date.now) {}

  /** True when a new diagnostic attempt is allowed. */
  shouldAttempt(): boolean {
    return this.now() >= this.nextAllowedAt;
  }

  recordFailure(): void {
    this.failures += 1;
    const delay = this.currentDelayMs(true);
    this.nextAllowedAt = this.now() + delay;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.nextAllowedAt = 0;
  }

  /** Delay after the most recent failure. 0 when no failure is outstanding. */
  currentDelayMs(afterFailure = false): number {
    if (this.failures === 0 && !afterFailure) return 0;
    const exp = Math.max(0, this.failures - 1);
    return Math.min(DIAGNOSTIC_BACKOFF_CAP_MS, DIAGNOSTIC_BACKOFF_BASE_MS * 2 ** exp);
  }
}
