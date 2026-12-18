import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { newDb } from 'pg-mem';
import {
  maskApiKey,
  validateCredentials,
  sealCredentials,
  openCredentials,
} from '../src/security/bitgetKeyRecords';
import { createPgBitgetKeyStore, BITGET_KEY_TABLE_SQL } from '../src/security/pgBitgetKeyStore';

const creds = { apiKey: 'AKIA1234567890abcd', secretKey: 'secret-value-123456', passphrase: 'pass-phrase' };

test('credentials round-trip for the same user', () => {
  const key = crypto.randomBytes(32);
  const rec = sealCredentials('alice', creds, key);
  assert.deepEqual(openCredentials('alice', rec, key), creds);
});

test('a record cannot be opened under another user id (AAD binding)', () => {
  const key = crypto.randomBytes(32);
  const rec = sealCredentials('alice', creds, key);
  assert.equal(openCredentials('bob', rec, key), null);
});

test('a record cannot be opened with the wrong master key', () => {
  const rec = sealCredentials('alice', creds, crypto.randomBytes(32));
  assert.equal(openCredentials('alice', rec, crypto.randomBytes(32)), null);
});

test('stored record contains no plain-text secret', () => {
  const rec = sealCredentials('alice', creds, crypto.randomBytes(32));
  const json = JSON.stringify(rec);
  for (const v of [creds.apiKey, creds.secretKey, creds.passphrase]) assert.equal(json.includes(v), false);
  assert.equal(rec.maskedKey, 'AKIA…abcd');
});

test('masking hides short keys entirely', () => {
  assert.equal(maskApiKey('short'), '****');
});

test('validation rejects missing, non-string and too-short values', () => {
  assert.equal(validateCredentials(null).ok, false);
  assert.equal(validateCredentials({ apiKey: 'x', secretKey: 'y', passphrase: 'z' }).ok, false);
  assert.equal(validateCredentials({ apiKey: 12345678, secretKey: 'abcdefgh', passphrase: 'pass' }).ok, false);
  const ok = validateCredentials({ apiKey: ' AKIA1234567890abcd ', secretKey: 'secret-value-123456', passphrase: 'pass-phrase' });
  assert.equal(ok.ok && ok.value.apiKey, 'AKIA1234567890abcd');
});

test('Postgres store: put, get, overwrite and delete, with no plain text in the table', async () => {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  await pool.query(BITGET_KEY_TABLE_SQL);
  const store = createPgBitgetKeyStore(pool);
  const key = crypto.randomBytes(32);

  assert.equal(await store.get('alice'), null);
  await store.put('alice', sealCredentials('alice', creds, key));
  const back = await store.get('alice');
  assert.ok(back);
  assert.deepEqual(openCredentials('alice', back, key), creds);

  const updated = { ...creds, apiKey: 'AKIA9999999999zzzz' };
  await store.put('alice', sealCredentials('alice', updated, key));
  assert.deepEqual(openCredentials('alice', (await store.get('alice'))!, key), updated);

  const raw = await pool.query('SELECT record FROM bitget_keys WHERE uid = $1', ['alice']);
  assert.equal(JSON.stringify(raw.rows[0]).includes(creds.secretKey), false);

  await store.delete('alice');
  assert.equal(await store.get('alice'), null);
});
