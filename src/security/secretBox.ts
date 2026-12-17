/**
 * Authenticated encryption for user secrets (exchange API keys) at rest.
 * AES-256-GCM, a fresh random 96-bit IV per message, and the auth tag verified on decrypt.
 * The master key comes from the environment (base64, 32 bytes). If it is missing or malformed,
 * every operation throws: nothing is ever stored in plain text as a fallback.
 */
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v1';

export interface SealedSecret {
  v: typeof VERSION;
  iv: string; // base64
  tag: string; // base64
  ct: string; // base64
}

export function loadMasterKey(envValue: string | undefined): Buffer {
  if (!envValue) throw new Error('SECRET_BOX_KEY is not set');
  const key = Buffer.from(envValue, 'base64');
  if (key.length !== 32) throw new Error('SECRET_BOX_KEY must decode to 32 bytes');
  return key;
}

/**
 * `aad` is optional additional authenticated data (for example a user id). It is not stored, and
 * the same value must be supplied to `open`, so a record cannot be moved to another context.
 */
export function seal(plaintext: string, key: Buffer, aad?: string): SealedSecret {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  if (aad !== undefined) cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    v: VERSION,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ct: ct.toString('base64'),
  };
}

/** Throws if the ciphertext, tag or IV was altered, or the key is wrong. */
export function open(sealed: SealedSecret, key: Buffer, aad?: string): string {
  if (sealed.v !== VERSION) throw new Error('unsupported secret format');
  const iv = Buffer.from(sealed.iv, 'base64');
  const tag = Buffer.from(sealed.tag, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new Error('malformed secret');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  if (aad !== undefined) decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(Buffer.from(sealed.ct, 'base64')), decipher.final()]);
  return pt.toString('utf8');
}
