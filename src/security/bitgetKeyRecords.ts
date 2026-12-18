/**
 * Encrypted per-user storage for Bitget API credentials.
 *
 * The credential set is sealed as one AES-256-GCM message whose additional authenticated data is
 * the user's uid. A record copied to another user therefore fails to open. Only a masked key is
 * kept in clear, for display. Plain-text credentials are never written to storage.
 */
import { seal, open, SealedSecret } from './secretBox';

export interface BitgetCredentials {
  apiKey: string;
  secretKey: string;
  passphrase: string;
}

export interface BitgetKeyRecord {
  sealed: SealedSecret;
  maskedKey: string;
  updatedAt: string;
}

export interface BitgetKeyStore {
  get(uid: string): Promise<BitgetKeyRecord | null>;
  put(uid: string, record: BitgetKeyRecord): Promise<void>;
  delete(uid: string): Promise<void>;
}

export function maskApiKey(apiKey: string): string {
  return apiKey.length <= 8 ? '****' : `${apiKey.slice(0, 4)}…${apiKey.slice(-4)}`;
}

export function validateCredentials(input: unknown): { ok: true; value: BitgetCredentials } | { ok: false; reason: string } {
  if (!input || typeof input !== 'object') return { ok: false, reason: 'INVALID_FORMAT' };
  const { apiKey, secretKey, passphrase } = input as Record<string, unknown>;
  if (typeof apiKey !== 'string' || typeof secretKey !== 'string' || typeof passphrase !== 'string') {
    return { ok: false, reason: 'INVALID_FORMAT' };
  }
  const value = { apiKey: apiKey.trim(), secretKey: secretKey.trim(), passphrase: passphrase.trim() };
  if (value.apiKey.length < 8 || value.secretKey.length < 8 || value.passphrase.length < 4) {
    return { ok: false, reason: 'INVALID_FORMAT' };
  }
  if (value.apiKey.length > 256 || value.secretKey.length > 256 || value.passphrase.length > 256) {
    return { ok: false, reason: 'INVALID_FORMAT' };
  }
  return { ok: true, value };
}

export function sealCredentials(uid: string, creds: BitgetCredentials, masterKey: Buffer, now: Date = new Date()): BitgetKeyRecord {
  return {
    sealed: seal(JSON.stringify(creds), masterKey, uid),
    maskedKey: maskApiKey(creds.apiKey),
    updatedAt: now.toISOString(),
  };
}

/** Returns null if the record cannot be opened for this uid (wrong key, moved record, or tampering). */
export function openCredentials(uid: string, record: BitgetKeyRecord, masterKey: Buffer): BitgetCredentials | null {
  try {
    const parsed = JSON.parse(open(record.sealed, masterKey, uid)) as Partial<BitgetCredentials>;
    if (typeof parsed.apiKey !== 'string' || typeof parsed.secretKey !== 'string' || typeof parsed.passphrase !== 'string') {
      return null;
    }
    return { apiKey: parsed.apiKey, secretKey: parsed.secretKey, passphrase: parsed.passphrase };
  } catch {
    return null;
  }
}
