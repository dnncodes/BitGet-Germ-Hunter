/**
 * RFC 6238 TOTP (HMAC-SHA1, 30-second step, 6 digits) for authenticator apps.
 * Verification accepts one step either side of the current time to tolerate clock drift, and
 * compares codes in constant time. Server-only: the secret never leaves the server in plain text
 * except once, at enrolment, inside the provisioning URI.
 */
import crypto from 'crypto';

const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW_STEPS = 1;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateSecretBase32(bytes = 20): string {
  return base32Encode(crypto.randomBytes(bytes));
}

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) throw new Error('invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** The code for a given counter (RFC 4226 HOTP, dynamic truncation). */
export function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  // Counter is a 64-bit big-endian integer; the high word is zero for any realistic time.
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  msg.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', secret).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

export function totpAt(secretBase32: string, epochMs: number): string {
  const counter = Math.floor(epochMs / 1000 / STEP_SECONDS);
  return hotp(base32Decode(secretBase32), counter);
}

/**
 * Returns the matching step offset (-1, 0, +1), or null. Only exact six-digit input is accepted.
 * Callers must also reject a reused code, by recording the matched counter (see `matchedCounter`).
 */
export function verifyTotp(
  secretBase32: string,
  code: string,
  epochMs: number,
): { ok: true; counter: number } | { ok: false } {
  if (!/^\d{6}$/.test(code)) return { ok: false };
  const secret = base32Decode(secretBase32);
  const now = Math.floor(epochMs / 1000 / STEP_SECONDS);
  let matched: number | null = null;
  for (let d = -WINDOW_STEPS; d <= WINDOW_STEPS; d++) {
    const counter = now + d;
    const candidate = hotp(secret, counter);
    // Constant-time comparison over equal-length strings.
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(code))) {
      matched = counter;
    }
  }
  return matched === null ? { ok: false } : { ok: true, counter: matched };
}

/**
 * Replay protection: a counter already used (or older) must be rejected. The caller persists the
 * last accepted counter per user and passes it here.
 */
export function isReplay(lastAcceptedCounter: number | null, counter: number): boolean {
  return lastAcceptedCounter !== null && counter <= lastAcceptedCounter;
}

export function provisioningUri(secretBase32: string, accountLabel: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
