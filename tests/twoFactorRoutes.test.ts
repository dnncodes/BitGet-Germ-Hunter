import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { registerTwoFactorRoutes, type TwoFactorAuthUser } from '../src/server/twoFactorRoutes';
import { StepUpGrants } from '../src/security/tradingSecondFactor';
import { totpAt } from '../src/security/totp';
import type { TotpRecord, TotpServiceDeps, TwoFactorStore } from '../src/security/totpService';

function memoryStore(): TwoFactorStore {
  const map = new Map<string, string>();
  return {
    async getTotp(uid) {
      const raw = map.get(uid);
      return raw ? (JSON.parse(raw) as TotpRecord) : null;
    },
    async putTotp(uid, record) {
      if (record) map.set(uid, JSON.stringify(record));
      else map.delete(uid);
    },
    async compareAndSetTotp(uid, expected, next) {
      if (map.get(uid) !== JSON.stringify(expected)) return false;
      if (next) map.set(uid, JSON.stringify(next));
      else map.delete(uid);
      return true;
    },
  };
}

interface Harness {
  url: string;
  close: () => Promise<void>;
  nowRef: { value: number };
  store: TwoFactorStore;
}

async function startHarness(opts: {
  user?: TwoFactorAuthUser | null;
  configured?: boolean;
}): Promise<Harness> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  const nowRef = { value: 1_700_000_000_000 };
  const store = memoryStore();
  const masterKey = crypto.randomBytes(32);
  const user = opts.user === undefined ? { uid: 'alice', email: 'alice@example.com' } : opts.user;
  const nowGrants = new StepUpGrants(() => nowRef.value);
  const svc: TotpServiceDeps = { store, masterKey, issuer: 'GERM Hunter', now: () => nowRef.value };
  registerTwoFactorRoutes(app, {
    authenticate: async () => user,
    getService: async () => (opts.configured === false ? null : svc),
    limiter: (_req, _res, next) => next(),
    grants: nowGrants,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    nowRef,
    store,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function getStatus(h: Harness) {
  const res = await fetch(h.url + '/api/2fa/totp/status');
  return (await res.json()) as { enabled: boolean; pending: boolean };
}

async function post(h: Harness, path: string, body: unknown = {}) {
  const res = await fetch(h.url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

test('unauthenticated requests are refused with 401', async () => {
  const h = await startHarness({ user: null });
  try {
    const r = await post(h, '/api/2fa/totp/enrol/start');
    assert.equal(r.status, 401);
    assert.equal(r.body.reason, 'UNAUTHENTICATED');
  } finally {
    await h.close();
  }
});

test('routes fail closed with 503 when 2FA is not configured', async () => {
  const h = await startHarness({ configured: false });
  try {
    const r = await post(h, '/api/2fa/totp/enrol/start');
    assert.equal(r.status, 503);
    assert.equal(r.body.reason, 'TWO_FACTOR_NOT_CONFIGURED');
  } finally {
    await h.close();
  }
});

test('enrol, confirm with a real code, then login verify accepts it only once', async () => {
  const h = await startHarness({});
  try {
    const start = await post(h, '/api/2fa/totp/enrol/start');
    assert.equal(start.status, 200);
    const secret = start.body.secretBase32 as string;
    assert.match(start.body.otpauthUri as string, /^otpauth:\/\/totp\//);

    // Stored secret is sealed: the raw secret must not appear in the persisted record.
    const stored = JSON.stringify(await h.store.getTotp('alice'));
    assert.equal(stored.includes(secret), false);

    const code = totpAt(secret, h.nowRef.value);
    const confirm = await post(h, '/api/2fa/totp/enrol/confirm', { code });
    assert.equal(confirm.status, 200);
    assert.equal(confirm.body.enabled, true);

    // Enabled: a second enrolment is refused.
    assert.equal((await post(h, '/api/2fa/totp/enrol/start')).status, 409);

    // The enrolment code consumed its step, so login needs the next 30-second code.
    h.nowRef.value += 30_000;
    const next = totpAt(secret, h.nowRef.value);
    const first = await post(h, '/api/2fa/totp/verify', { code: next });
    assert.equal(first.status, 200);
    const replay = await post(h, '/api/2fa/totp/verify', { code: next });
    assert.equal(replay.status, 409);
    assert.equal(replay.body.reason, 'CODE_ALREADY_USED');
  } finally {
    await h.close();
  }
});

test('a wrong code is refused with 401 and does not enable 2FA', async () => {
  const h = await startHarness({});
  try {
    await post(h, '/api/2fa/totp/enrol/start');
    const r = await post(h, '/api/2fa/totp/enrol/confirm', { code: '000000' });
    assert.equal(r.status, 401);
    assert.equal(r.body.reason, 'INVALID_CODE');
    const status = await getStatus(h);
    assert.equal(status.enabled, false);
    assert.equal(status.pending, true);
  } finally {
    await h.close();
  }
});

test('malformed codes are rejected before any check runs', async () => {
  const h = await startHarness({});
  try {
    for (const code of ['12345', '1234567', 'abcdef', 123456, undefined]) {
      const r = await post(h, '/api/2fa/totp/verify', { code });
      assert.equal(r.status, 400, `code ${String(code)}`);
      assert.equal(r.body.reason, 'INVALID_FORMAT');
    }
  } finally {
    await h.close();
  }
});

test('disable requires a current valid code', async () => {
  const h = await startHarness({});
  try {
    const start = await post(h, '/api/2fa/totp/enrol/start');
    const secret = start.body.secretBase32 as string;
    await post(h, '/api/2fa/totp/enrol/confirm', { code: totpAt(secret, h.nowRef.value) });

    // Advance one full step so the code used at enrolment is not reused.
    h.nowRef.value += 30_000;
    const bad = await post(h, '/api/2fa/totp/disable', { code: '000000' });
    assert.equal(bad.status, 401);

    const ok = await post(h, '/api/2fa/totp/disable', { code: totpAt(secret, h.nowRef.value) });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.enabled, false);

    const status = await getStatus(h);
    assert.equal(status.enabled, false);
    assert.equal(status.pending, false);
  } finally {
    await h.close();
  }
});
