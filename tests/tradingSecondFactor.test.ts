import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { StepUpGrants, checkTradingSecondFactor, STEP_UP_TTL_MS } from '../src/security/tradingSecondFactor';
import type { TotpRecord, TotpServiceDeps, TwoFactorStore } from '../src/security/totpService';

function storeWith(record: TotpRecord | null): TwoFactorStore {
  return {
    async getTotp() {
      return record;
    },
    async putTotp() {},
    async compareAndSetTotp() {
      return true;
    },
  };
}

const enabled: TotpRecord = {
  status: 'ENABLED',
  sealedSecret: { v: 'v1', iv: 'aXY=', tag: 'dGFn', ct: 'Y3Q=' },
  lastCounter: 1,
};

function svc(record: TotpRecord | null): () => Promise<TotpServiceDeps> {
  const deps: TotpServiceDeps = {
    store: storeWith(record),
    masterKey: crypto.randomBytes(32),
    issuer: 'test',
    now: () => 0,
  };
  return async () => deps;
}

test('grants expire after the window and can be revoked', () => {
  let t = 0;
  const g = new StepUpGrants(() => t);
  assert.equal(g.isGranted('u'), false);
  g.grant('u');
  t = STEP_UP_TTL_MS - 1;
  assert.equal(g.isGranted('u'), true);
  t = STEP_UP_TTL_MS;
  assert.equal(g.isGranted('u'), false);
  g.grant('u');
  g.revoke('u');
  assert.equal(g.isGranted('u'), false);
});

test('grants are per user', () => {
  const g = new StepUpGrants(() => 0);
  g.grant('alice');
  assert.equal(g.isGranted('bob'), false);
});

test('trading is refused with 503 when 2FA is not configured', async () => {
  const r = await checkTradingSecondFactor(async () => null, new StepUpGrants(), 'u');
  assert.deepEqual(r, { ok: false, status: 503, reason: 'TWO_FACTOR_NOT_CONFIGURED' });
});

test('trading is refused for users who have not enrolled', async () => {
  const r = await checkTradingSecondFactor(svc(null), new StepUpGrants(), 'u');
  assert.deepEqual(r, { ok: false, status: 403, reason: 'TWO_FACTOR_NOT_ENROLLED' });
});

test('a pending (unconfirmed) enrolment does not allow trading', async () => {
  const pending: TotpRecord = { ...enabled, status: 'PENDING', lastCounter: null };
  const grants = new StepUpGrants(() => 0);
  grants.grant('u');
  const r = await checkTradingSecondFactor(svc(pending), grants, 'u');
  assert.equal(r.ok === false && r.reason, 'TWO_FACTOR_NOT_ENROLLED');
});

test('an enrolled user without a current step-up is refused', async () => {
  const r = await checkTradingSecondFactor(svc(enabled), new StepUpGrants(() => 0), 'u');
  assert.deepEqual(r, { ok: false, status: 403, reason: 'TWO_FACTOR_STEP_UP_REQUIRED' });
});

test('an enrolled user with a current step-up is allowed', async () => {
  const grants = new StepUpGrants(() => 0);
  grants.grant('u');
  const r = await checkTradingSecondFactor(svc(enabled), grants, 'u');
  assert.deepEqual(r, { ok: true });
});
