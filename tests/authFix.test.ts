// Sign-in and credential-gate tests. Offline: no Google or Firebase network calls are made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAuthError } from '../src/utils/authErrors';
import { normalizeCredential } from '../src/utils/credentialNormalize';
import { extractBearerToken, authenticateExpressRequest } from '../src/server/firebaseAuthGuard';

// ---- Firebase error mapping ------------------------------------------------

test('auth error: popup-blocked is readable and offers the redirect fallback', () => {
  const info = describeAuthError({ code: 'auth/popup-blocked', message: 'Firebase: Error (auth/popup-blocked).' });
  assert.equal(info.code, 'auth/popup-blocked');
  assert.equal(info.canRetryWithRedirect, true);
  assert.match(info.message, /blocked the Google sign-in window/);
  assert.doesNotMatch(info.message, /Firebase: Error/, 'raw SDK text must not reach the user');
});

test('auth error: unauthorized-domain tells the user where to fix it', () => {
  const info = describeAuthError({ code: 'auth/unauthorized-domain' });
  assert.equal(info.canRetryWithRedirect, false);
  assert.match(info.message, /Authorized domains/);
});

test('auth error: unknown or non-object errors never yield an empty message', () => {
  for (const err of [undefined, null, 'boom', 42, {}, { code: 'weird' }]) {
    const info = describeAuthError(err);
    assert.ok(info.message.length > 20, `message for ${JSON.stringify(err)} must be actionable`);
    assert.equal(info.canRetryWithRedirect, false);
  }
  assert.equal(describeAuthError({ code: 'weird' }).code, 'auth/unknown');
});

test('auth error: a cancelled popup is not retried as a redirect', () => {
  const info = describeAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(info.canRetryWithRedirect, false);
  assert.match(info.message, /closed before it finished/);
});

// ---- Credential normalisation ----------------------------------------------

test('normaliser: strips zero-width, BOM, NBSP, soft hyphen, quotes and inner spaces', () => {
  const messy = '\u201C\uFEFFbg_\u200B1234\u00A0abcd\u00AD ef\r\n\t"';
  assert.equal(normalizeCredential(messy), 'bg_1234abcdef');
});

test('normaliser: a valid key with a stray space reaches the same length as a clean key', () => {
  const clean = 'bg_' + 'a'.repeat(31); // 34 chars
  assert.equal(clean.length, 34);
  assert.equal(normalizeCredential(` ${clean} \u200B`).length, 34);
  assert.equal(normalizeCredential(` ${clean} \u200B`), clean);
});

test('normaliser: idempotent and tolerant of non-string input', () => {
  const once = normalizeCredential(' "bg_x\u200B" ');
  assert.equal(normalizeCredential(once), once);
  assert.equal(normalizeCredential(undefined), '');
  assert.equal(normalizeCredential(null), '');
  assert.equal(normalizeCredential(12345), '12345');
});

// ---- Server gate: unauthenticated requests are blocked ---------------------

function fakeReq(headers: Record<string, string>) {
  return { headers } as any;
}

test('gate: no Authorization header yields no user', async () => {
  assert.equal(extractBearerToken(fakeReq({})), null);
  assert.equal(await authenticateExpressRequest(fakeReq({})), null);
});

test('gate: a short or non-Bearer token is rejected before verification', async () => {
  assert.equal(extractBearerToken(fakeReq({ authorization: 'Bearer short' })), null);
  assert.equal(extractBearerToken(fakeReq({ authorization: 'Basic abcdefghijklmnopqrstuvwxyz' })), null);
  assert.equal(await authenticateExpressRequest(fakeReq({ authorization: 'Bearer short' })), null);
});

test('gate: a malformed JWT is rejected without any network call', async () => {
  const notAJwt = 'Bearer ' + 'x'.repeat(40); // long enough to pass extraction, not three segments
  assert.equal(await authenticateExpressRequest(fakeReq({ authorization: notAJwt })), null);
});
