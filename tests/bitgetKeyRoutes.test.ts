import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { registerBitgetKeyRoutes } from '../src/server/bitgetKeyRoutes';
import type { BitgetKeyRecord, BitgetKeyStore } from '../src/security/bitgetKeyRecords';
import type { TradingSecondFactorResult } from '../src/security/tradingSecondFactor';

function memStore(): BitgetKeyStore {
  const m = new Map<string, BitgetKeyRecord>();
  return {
    async get(uid) { return m.get(uid) ?? null; },
    async put(uid, r) { m.set(uid, r); },
    async delete(uid) { m.delete(uid); },
  };
}

const creds = { apiKey: 'AKIA1234567890abcd', secretKey: 'secret-value-123456', passphrase: 'pass-phrase' };

async function start(opts: { user?: { uid: string } | null; configured?: boolean; second?: TradingSecondFactorResult }) {
  const app = express();
  app.use(express.json());
  const store = memStore();
  const masterKey = crypto.randomBytes(32);
  registerBitgetKeyRoutes(app, {
    authenticate: async () => (opts.user === undefined ? { uid: 'alice' } : opts.user),
    getKeyStore: async () => (opts.configured === false ? null : { store, masterKey }),
    checkSecondFactor: async () => opts.second ?? { ok: true },
    limiter: (_q, _s, n) => n(),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/bitget/keys`;
  return { url, store, close: () => new Promise<void>((r) => server.close(() => r())) };
}

test('refuses unauthenticated requests', async () => {
  const h = await start({ user: null });
  try {
    assert.equal((await fetch(h.url)).status, 401);
  } finally { await h.close(); }
});

test('fails closed with 503 when key storage is not configured', async () => {
  const h = await start({ configured: false });
  try {
    const r = await fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(creds) });
    assert.equal(r.status, 503);
  } finally { await h.close(); }
});

test('saving keys is refused without a current 2FA window', async () => {
  const h = await start({ second: { ok: false, status: 403, reason: 'TWO_FACTOR_STEP_UP_REQUIRED' } });
  try {
    const r = await fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(creds) });
    assert.equal(r.status, 403);
    assert.equal(await h.store.get('alice'), null);
  } finally { await h.close(); }
});

test('save, status and delete work with a 2FA window; status never returns a secret', async () => {
  const h = await start({});
  try {
    const save = await fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(creds) });
    assert.equal(save.status, 200);
    const saved = await save.text();
    assert.equal(saved.includes(creds.secretKey), false);
    assert.equal(saved.includes(creds.passphrase), false);

    const status = await fetch(h.url).then((r) => r.text());
    assert.equal(status.includes(creds.apiKey), false);
    assert.equal(status.includes(creds.secretKey), false);
    assert.match(status, /"saved":true/);
    assert.match(status, /AKIA…abcd/);

    const del = await fetch(h.url, { method: 'DELETE' });
    assert.equal(del.status, 200);
    assert.equal(await h.store.get('alice'), null);
  } finally { await h.close(); }
});

test('invalid credential shape is rejected before storage', async () => {
  const h = await start({});
  try {
    const r = await fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey: 'x' }) });
    assert.equal(r.status, 400);
    assert.equal(await h.store.get('alice'), null);
  } finally { await h.close(); }
});
