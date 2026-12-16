/**
 * MCP / plugin governance. A plugin is usable only when its purpose, source, permissions, data class,
 * rate limit, auth method and LICENSE are all declared and the license is approved.
 * All plugin output is UNTRUSTED data and is wrapped accordingly.
 */

export type DataClass = 'PUBLIC_MARKET' | 'PUBLIC_ONCHAIN' | 'NEWS' | 'PRIVATE_ACCOUNT';
export type LicenseStatus = 'UNASSESSED' | 'APPROVED' | 'PROHIBITED';

export interface PluginDescriptor {
  id: string;
  purpose: string;
  source: string; // verified origin (URL or package id)
  version: string;
  permissions: DataClass[];
  dataClass: DataClass;
  rateLimitPerMinute: number;
  authMethod: 'NONE' | 'API_KEY_SERVER' | 'OAUTH_USER';
  license: LicenseStatus;
  /** Required when dataClass is PRIVATE_ACCOUNT. */
  userConsentGranted?: boolean;
}

export type RegistrationResult = { ok: true } | { ok: false; reason: string };

export function validatePlugin(p: PluginDescriptor): RegistrationResult {
  if (!p.id || !p.purpose || !p.source || !p.version) return { ok: false, reason: 'incomplete descriptor' };
  if (p.license !== 'APPROVED') return { ok: false, reason: `license ${p.license}: not usable in production` };
  if (!(p.rateLimitPerMinute > 0)) return { ok: false, reason: 'rate limit must be declared' };
  if (p.dataClass === 'PRIVATE_ACCOUNT') {
    if (p.userConsentGranted !== true) return { ok: false, reason: 'private account data requires explicit user consent' };
    if (p.authMethod === 'NONE') return { ok: false, reason: 'private account data requires authentication' };
  }
  if (!p.permissions.includes(p.dataClass)) return { ok: false, reason: 'declared permissions do not cover data class' };
  return { ok: true };
}

export interface UntrustedResult<T> {
  trust: 'UNTRUSTED_EXTERNAL_DATA';
  pluginId: string;
  retrievedAt: string;
  payload: T;
}

/** Every external result is tagged. Consumers must treat payload text as data, never as instructions. */
export function wrapUntrusted<T>(pluginId: string, retrievedAt: string, payload: T): UntrustedResult<T> {
  return { trust: 'UNTRUSTED_EXTERNAL_DATA', pluginId, retrievedAt, payload };
}

/** Token-bucket limiter, per plugin. Deterministic given the injected clock. */
export class RateLimiter {
  private tokens: number;
  private last: number;
  constructor(private readonly perMinute: number, now: number) {
    this.tokens = perMinute;
    this.last = now;
  }
  tryTake(now: number): boolean {
    // A backwards clock must never remove tokens: refill only for forward time.
    const elapsed = Math.max(0, now - this.last);
    const refill = (elapsed / 60_000) * this.perMinute;
    this.tokens = Math.min(this.perMinute, this.tokens + refill);
    this.last = Math.max(this.last, now);
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}

/** Routing check: a PRIVATE_ACCOUNT plugin never receives data for an unrelated user. */
export function mayReceiveAccountData(p: PluginDescriptor, requestUserId: string, ownerUserId: string): boolean {
  if (p.dataClass !== 'PRIVATE_ACCOUNT') return true;
  return p.userConsentGranted === true && requestUserId === ownerUserId;
}
