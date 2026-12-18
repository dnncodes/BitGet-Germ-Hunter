/**
 * Per-user Bitget API credentials, encrypted at rest and gated by a second factor.
 *
 *  - Storing or reading a key requires `secondFactorVerified === true` for THIS request. The caller
 *    must derive that flag from a verified TOTP or passkey check made moments ago, never from a
 *    stored session flag.
 *  - Each user's credential is sealed separately with AES-256-GCM. A user's record cannot be read
 *    with another user's id, because the uid is bound as additional authenticated data.
 *  - Credentials are returned only to server code that needs to sign a request. They are never
 *    included in any API response.
 */
import { seal, open, SealedSecret } from './secretBox';

export interface BitgetCredentials {
  apiKey: string;
  apiSecret: string;
  passphrase: string;
}

export interface KeyStore {
  getKey(uid: string): Promise<SealedSecret | null>;
  putKey(uid: string, sealed: SealedSecret | null): Promise<void>;
}

export interface VaultDeps {
  store: KeyStore;
  masterKey: Buffer;
}

export type VaultResult = { ok: true } | { ok: false; reason: string };

function isCredentials(v: unknown): v is BitgetCredentials {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.apiKey === 'string' &&
    typeof o.apiSecret === 'string' &&
    typeof o.passphrase === 'string' &&
    o.apiKey.length > 0 &&
    o.apiSecret.length > 0 &&
    o.passphrase.length > 0
  );
}

/** Binds a sealed record to one user by using the uid as the context string. */
function context(uid: string): string {
  return `bitget-key:${uid}`;
}

export async function storeBitgetCredentials(
  deps: VaultDeps,
  uid: string,
  creds: unknown,
  secondFactorVerified: boolean,
): Promise<VaultResult> {
  if (!secondFactorVerified) return { ok: false, reason: 'SECOND_FACTOR_REQUIRED' };
  if (!isCredentials(creds)) return { ok: false, reason: 'INVALID_CREDENTIALS' };
  const sealed = seal(JSON.stringify(creds), deps.masterKey, context(uid));
  await deps.store.putKey(uid, sealed);
  return { ok: true };
}

/** Server-side use only. Returns null when there is no key, or when the second factor is missing. */
export async function loadBitgetCredentials(
  deps: VaultDeps,
  uid: string,
  secondFactorVerified: boolean,
): Promise<BitgetCredentials | null> {
  if (!secondFactorVerified) return null;
  const sealed = await deps.store.getKey(uid);
  if (!sealed) return null;
  try {
    const parsed = JSON.parse(open(sealed, deps.masterKey, context(uid))) as unknown;
    return isCredentials(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function deleteBitgetCredentials(
  deps: VaultDeps,
  uid: string,
  secondFactorVerified: boolean,
): Promise<VaultResult> {
  if (!secondFactorVerified) return { ok: false, reason: 'SECOND_FACTOR_REQUIRED' };
  await deps.store.putKey(uid, null);
  return { ok: true };
}
