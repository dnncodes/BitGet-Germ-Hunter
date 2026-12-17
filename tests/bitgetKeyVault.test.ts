import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  storeBitgetCredentials,
  loadBitgetCredentials,
  deleteBitgetCredentials,
  KeyStore,
  VaultDeps,
} from '../src/security/bitgetKeyVault';
import { SealedSecret } from '../src/security/secretBox';

function memKeyStore(): KeyStore & { rows: Map<string, SealedSecret | null> } {
  const rows = new Map<string, SealedSecret | null>();
  return {
    rows,
    async getKey(uid) {
      return rows.get(uid) ?? null;
    },
    async putKey(uid, sealed) {
      rows.set(uid, sealed);
    },
  };
}

function deps(): VaultDeps & { store: ReturnType<typeof memKeyStore> } {
  return { store: memKeyStore(), masterKey: crypto.randomBytes(32) };
}

const creds = { apiKey: 'ak-123', apiSecret: 'sk-456', passphrase: 'pp-789' };

test('storing a key requires a second factor verified for this request', async () => {
  const d = deps();
  assert.deepEqual(await storeBitgetCredentials(d, 'u1', creds, false), {
    ok: false,
    reason: 'SECOND_FACTOR_REQUIRED',
  });
  assert.equal(d.store.rows.get('u1') ?? null, null);
});

test('stored key is encrypted at rest and round-trips only with the second factor', async () => {
  const d = deps();
  assert.deepEqual(await storeBitgetCredentials(d, 'u1', creds, true), { ok: true });
  assert.equal(JSON.stringify(d.store.rows.get('u1')).includes('sk-456'), false);
  assert.equal(await loadBitgetCredentials(d, 'u1', false), null);
  assert.deepEqual(await loadBitgetCredentials(d, 'u1', true), creds);
});

test('a record sealed for one user cannot be read as another user', async () => {
  const d = deps();
  await storeBitgetCredentials(d, 'alice', creds, true);
  // Move alice's sealed record under bob's id; the uid is bound as AAD, so it must not open.
  d.store.rows.set('bob', d.store.rows.get('alice') ?? null);
  assert.equal(await loadBitgetCredentials(d, 'bob', true), null);
});

test('tampered or wrong-key records read as absent, never as partial data', async () => {
  const d = deps();
  await storeBitgetCredentials(d, 'u1', creds, true);
  const sealed = d.store.rows.get('u1') as SealedSecret;
  const ct = Buffer.from(sealed.ct, 'base64');
  ct[0] ^= 0x01;
  d.store.rows.set('u1', { ...sealed, ct: ct.toString('base64') });
  assert.equal(await loadBitgetCredentials(d, 'u1', true), null);

  const other = { ...deps(), store: d.store };
  await storeBitgetCredentials(d, 'u2', creds, true);
  assert.equal(await loadBitgetCredentials(other, 'u2', true), null);
});

test('invalid credential shapes are refused', async () => {
  const d = deps();
  assert.deepEqual(await storeBitgetCredentials(d, 'u1', { apiKey: 'a' }, true), {
    ok: false,
    reason: 'INVALID_CREDENTIALS',
  });
  assert.deepEqual(await storeBitgetCredentials(d, 'u1', { apiKey: '', apiSecret: 'x', passphrase: 'y' }, true), {
    ok: false,
    reason: 'INVALID_CREDENTIALS',
  });
});

test('deleting a key requires the second factor too', async () => {
  const d = deps();
  await storeBitgetCredentials(d, 'u1', creds, true);
  assert.deepEqual(await deleteBitgetCredentials(d, 'u1', false), { ok: false, reason: 'SECOND_FACTOR_REQUIRED' });
  assert.notEqual(d.store.rows.get('u1'), null);
  assert.deepEqual(await deleteBitgetCredentials(d, 'u1', true), { ok: true });
  assert.equal(await loadBitgetCredentials(d, 'u1', true), null);
});
