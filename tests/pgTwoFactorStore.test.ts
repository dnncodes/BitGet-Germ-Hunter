import test from 'node:test';
import assert from 'node:assert/strict';
import { newDb } from 'pg-mem';
import { createPgTwoFactorStore, TOTP_TABLE_SQL } from '../src/security/pgTwoFactorStore';
import type { TotpRecord } from '../src/security/totpService';

async function freshStore() {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  await pool.query(TOTP_TABLE_SQL);
  return createPgTwoFactorStore(pool);
}

const rec = (lastCounter: number | null, status: 'PENDING' | 'ENABLED' = 'ENABLED'): TotpRecord => ({
  status,
  sealedSecret: { v: 'v1', iv: 'aXY=', tag: 'dGFn', ct: 'Y3Q=' },
  lastCounter,
});

test('put then get round-trips a record, and get returns null when absent', async () => {
  const store = await freshStore();
  assert.equal(await store.getTotp('u1'), null);
  await store.putTotp('u1', rec(5));
  assert.deepEqual(await store.getTotp('u1'), rec(5));
});

test('put replaces the existing record for the same user', async () => {
  const store = await freshStore();
  await store.putTotp('u1', rec(5));
  await store.putTotp('u1', rec(9));
  assert.equal((await store.getTotp('u1'))?.lastCounter, 9);
});

test('compare-and-set succeeds only against the current record', async () => {
  const store = await freshStore();
  await store.putTotp('u1', rec(5));
  const current = (await store.getTotp('u1')) as TotpRecord;
  assert.equal(await store.compareAndSetTotp('u1', current, rec(6)), true);
  // The old snapshot is now stale and must be refused.
  assert.equal(await store.compareAndSetTotp('u1', current, rec(7)), false);
  assert.equal((await store.getTotp('u1'))?.lastCounter, 6);
});

test('compare-and-set with null removes the record only when it still matches', async () => {
  const store = await freshStore();
  await store.putTotp('u1', rec(5));
  const current = (await store.getTotp('u1')) as TotpRecord;
  await store.putTotp('u1', rec(8));
  assert.equal(await store.compareAndSetTotp('u1', current, null), false);
  assert.notEqual(await store.getTotp('u1'), null);
});

test('records are isolated per user', async () => {
  const store = await freshStore();
  await store.putTotp('alice', rec(1));
  await store.putTotp('bob', rec(2));
  assert.equal((await store.getTotp('alice'))?.lastCounter, 1);
  assert.equal((await store.getTotp('bob'))?.lastCounter, 2);
});
