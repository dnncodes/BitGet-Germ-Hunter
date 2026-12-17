import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createFileTwoFactorStore } from '../src/security/fileTwoFactorStore';
import { TotpRecord } from '../src/security/totpService';

const rec = (counter: number | null): TotpRecord => ({
  status: 'ENABLED',
  sealedSecret: { v: 'v1', iv: 'aXY=', tag: 'dGFn', ct: 'Y3Q=' },
  lastCounter: counter,
});

function tempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'twofa-test-'));
  return path.join(dir, 'store.json');
}

test('records persist across store instances', async () => {
  const file = tempFile();
  await createFileTwoFactorStore(file).putTotp('u1', rec(5));
  assert.deepEqual(await createFileTwoFactorStore(file).getTotp('u1'), rec(5));
});

test('compare-and-set fails when the stored record is stale', async () => {
  const store = createFileTwoFactorStore(tempFile());
  await store.putTotp('u1', rec(5));
  assert.equal(await store.compareAndSetTotp('u1', rec(4), rec(6)), false);
  assert.equal(await store.compareAndSetTotp('u1', rec(5), rec(6)), true);
  assert.deepEqual(await store.getTotp('u1'), rec(6));
});

test('concurrent compare-and-set: exactly one of two competing writers wins', async () => {
  const store = createFileTwoFactorStore(tempFile());
  await store.putTotp('u1', rec(5));
  const [a, b] = await Promise.all([
    store.compareAndSetTotp('u1', rec(5), rec(6)),
    store.compareAndSetTotp('u1', rec(5), rec(7)),
  ]);
  assert.equal([a, b].filter(Boolean).length, 1);
});

test('the file holds sealed records only and is written with owner-only permissions', async () => {
  const file = tempFile();
  await createFileTwoFactorStore(file).putTotp('u1', rec(5));
  const raw = fs.readFileSync(file, 'utf8');
  assert.equal(raw.includes('JBSWY3DPEHPK3PXP'), false);
  assert.ok(raw.includes('"ct"'));
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  }
});
