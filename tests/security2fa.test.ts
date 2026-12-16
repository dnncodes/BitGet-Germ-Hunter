import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  base32Encode,
  base32Decode,
  totpAt,
  verifyTotp,
  isReplay,
  provisioningUri,
} from '../src/security/totp';
import { seal, open, loadMasterKey } from '../src/security/secretBox';

// RFC 6238 Appendix B test secret: ASCII "12345678901234567890".
const RFC_SECRET_ASCII = '12345678901234567890';
const RFC_SECRET_B32 = base32Encode(Buffer.from(RFC_SECRET_ASCII, 'ascii'));

test('base32 round-trips and matches the RFC secret encoding', () => {
  assert.equal(RFC_SECRET_B32, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(base32Decode(RFC_SECRET_B32).toString('ascii'), RFC_SECRET_ASCII);
});

// RFC 6238 Appendix B (SHA1). The RFC lists 8-digit codes; the 6-digit codes are their last six digits.
test('TOTP matches RFC 6238 SHA1 vectors (6-digit truncation)', () => {
  assert.equal(totpAt(RFC_SECRET_B32, 59 * 1000), '287082');
  assert.equal(totpAt(RFC_SECRET_B32, 1111111109 * 1000), '081804');
  assert.equal(totpAt(RFC_SECRET_B32, 1234567890 * 1000), '005924');
  assert.equal(totpAt(RFC_SECRET_B32, 2000000000 * 1000), '279037');
});

test('verifyTotp accepts the current step and one step of drift, and rejects two steps', () => {
  const now = 1234567890 * 1000;
  const current = totpAt(RFC_SECRET_B32, now);
  assert.equal(verifyTotp(RFC_SECRET_B32, current, now).ok, true);
  const prev = totpAt(RFC_SECRET_B32, now - 30_000);
  assert.equal(verifyTotp(RFC_SECRET_B32, prev, now).ok, true);
  const twoBack = totpAt(RFC_SECRET_B32, now - 60_000);
  if (twoBack !== current && twoBack !== prev) {
    assert.equal(verifyTotp(RFC_SECRET_B32, twoBack, now).ok, false);
  }
});

test('verifyTotp rejects malformed input', () => {
  const now = 59 * 1000;
  assert.equal(verifyTotp(RFC_SECRET_B32, '28708', now).ok, false);
  assert.equal(verifyTotp(RFC_SECRET_B32, '28708a', now).ok, false);
  assert.equal(verifyTotp(RFC_SECRET_B32, '2870821', now).ok, false);
});

test('verifyTotp returns the matched counter, which makes replay detectable', () => {
  const now = 59 * 1000;
  const r = verifyTotp(RFC_SECRET_B32, '287082', now);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(isReplay(null, r.counter), false);
    assert.equal(isReplay(r.counter, r.counter), true);
    assert.equal(isReplay(r.counter - 1, r.counter), false);
  }
});

test('provisioning URI carries the secret, issuer and standard parameters', () => {
  const uri = provisioningUri(RFC_SECRET_B32, 'user@example.test', 'GERM');
  assert.ok(uri.startsWith('otpauth://totp/'));
  assert.ok(uri.includes(`secret=${RFC_SECRET_B32}`));
  assert.ok(uri.includes('digits=6'));
  assert.ok(uri.includes('period=30'));
});

test('secret box round-trips and uses a fresh IV per message', () => {
  const key = crypto.randomBytes(32);
  const a = seal('api-key-123', key);
  const b = seal('api-key-123', key);
  assert.notEqual(a.iv, b.iv);
  assert.equal(open(a, key), 'api-key-123');
});

test('secret box rejects tampered ciphertext, tags and the wrong key', () => {
  const key = crypto.randomBytes(32);
  const sealed = seal('secret', key);
  const ctBytes = Buffer.from(sealed.ct, 'base64');
  ctBytes[0] ^= 0x01;
  assert.throws(() => open({ ...sealed, ct: ctBytes.toString('base64') }, key));
  const tagBytes = Buffer.from(sealed.tag, 'base64');
  tagBytes[0] ^= 0x01;
  assert.throws(() => open({ ...sealed, tag: tagBytes.toString('base64') }, key));
  assert.throws(() => open(sealed, crypto.randomBytes(32)));
});

test('master key must be present and 32 bytes; there is no plain-text fallback', () => {
  assert.throws(() => loadMasterKey(undefined));
  assert.throws(() => loadMasterKey(Buffer.from('short').toString('base64')));
  assert.equal(loadMasterKey(crypto.randomBytes(32).toString('base64')).length, 32);
});
