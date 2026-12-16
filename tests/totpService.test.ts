import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  startTotpEnrolment,
  confirmTotpEnrolment,
  verifyTotpAtLogin,
  disableTotp,
  TotpRecord,
  TwoFactorStore,
  TotpServiceDeps,
} from '../src/security/totpService';
import { totpAt, base32Decode } from '../src/security/totp';

function memStore(): TwoFactorStore & { rows: Map<string, TotpRecord | null> } {
  const rows = new Map<string, TotpRecord | null>();
  return {
    rows,
    async getTotp(uid) {
      return rows.get(uid) ?? null;
    },
    async putTotp(uid, record) {
      rows.set(uid, record);
    },
  };
}

function deps(now: number): TotpServiceDeps & { store: ReturnType<typeof memStore> } {
  return {
    store: memStore(),
    masterKey: crypto.randomBytes(32),
    issuer: 'GERM',
    now: () => now,
  };
}

test('enrolment is pending until a valid code is confirmed', async () => {
  const t = 1_700_000_000_000;
  const d = deps(t);
  const started = await startTotpEnrolment(d, 'u1', 'user@example.test');
  assert.equal(started.ok, true);
  if (!started.ok) return;
  // Stored secret is sealed, not the plain base32 secret.
  const stored = d.store.rows.get('u1');
  assert.equal(stored?.status, 'PENDING');
  assert.equal(JSON.stringify(stored).includes(started.secretBase32), false);

  // Login is refused while enrolment is only pending.
  assert.deepEqual(await verifyTotpAtLogin(d, 'u1', totpAt(started.secretBase32, t)), {
    ok: false,
    reason: 'NOT_ENROLLED',
  });

  // A wrong code does not enable 2FA.
  assert.deepEqual(await confirmTotpEnrolment(d, 'u1', '000000'), { ok: false, reason: 'INVALID_CODE' });
  assert.equal(d.store.rows.get('u1')?.status, 'PENDING');

  // The right code enables it.
  assert.deepEqual(await confirmTotpEnrolment(d, 'u1', totpAt(started.secretBase32, t)), { ok: true });
  assert.equal(d.store.rows.get('u1')?.status, 'ENABLED');
});

test('a code used at enrolment cannot be replayed at login in the same step', async () => {
  const t = 1_700_000_000_000;
  const d = deps(t);
  const started = await startTotpEnrolment(d, 'u2', 'x@example.test');
  if (!started.ok) assert.fail('enrolment should start');
  const code = totpAt(started.secretBase32, t);
  assert.equal((await confirmTotpEnrolment(d, 'u2', code)).ok, true);
  assert.deepEqual(await verifyTotpAtLogin(d, 'u2', code), { ok: false, reason: 'CODE_ALREADY_USED' });
});

test('login accepts a fresh code and rejects that code on a second attempt', async () => {
  const t0 = 1_700_000_000_000;
  const d = deps(t0);
  const started = await startTotpEnrolment(d, 'u3', 'x@example.test');
  if (!started.ok) assert.fail('enrolment should start');
  await confirmTotpEnrolment(d, 'u3', totpAt(started.secretBase32, t0));

  const later = t0 + 60_000;
  const fresh = { ...d, now: () => later };
  const code = totpAt(started.secretBase32, later);
  assert.deepEqual(await verifyTotpAtLogin(fresh, 'u3', code), { ok: true });
  assert.deepEqual(await verifyTotpAtLogin(fresh, 'u3', code), { ok: false, reason: 'CODE_ALREADY_USED' });
});

test('an enrolled user cannot restart enrolment, and disabling removes the factor', async () => {
  const t = 1_700_000_000_000;
  const d = deps(t);
  const started = await startTotpEnrolment(d, 'u4', 'x@example.test');
  if (!started.ok) assert.fail('enrolment should start');
  await confirmTotpEnrolment(d, 'u4', totpAt(started.secretBase32, t));
  assert.deepEqual(await startTotpEnrolment(d, 'u4', 'x@example.test'), { ok: false, reason: 'ALREADY_ENABLED' });
  await disableTotp(d, 'u4');
  assert.deepEqual(await verifyTotpAtLogin(d, 'u4', totpAt(started.secretBase32, t)), {
    ok: false,
    reason: 'NOT_ENROLLED',
  });
});

test('secrets are per user: one user cannot satisfy another user’s second factor', async () => {
  const t = 1_700_000_000_000;
  const d = deps(t);
  const a = await startTotpEnrolment(d, 'alice', 'a@example.test');
  const b = await startTotpEnrolment(d, 'bob', 'b@example.test');
  if (!a.ok || !b.ok) assert.fail('enrolment should start');
  await confirmTotpEnrolment(d, 'alice', totpAt(a.secretBase32, t));
  await confirmTotpEnrolment(d, 'bob', totpAt(b.secretBase32, t));
  assert.notEqual(a.secretBase32, b.secretBase32);
  const later = t + 60_000;
  const aliceFresh = { ...d, now: () => later };
  assert.deepEqual(await verifyTotpAtLogin(aliceFresh, 'alice', totpAt(b.secretBase32, later)), {
    ok: false,
    reason: 'INVALID_CODE',
  });
  // Sanity: the secrets decode to the expected length.
  assert.equal(base32Decode(a.secretBase32).length, 20);
});
