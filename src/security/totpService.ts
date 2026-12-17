/**
 * Authenticator-app (TOTP) enrolment and login checks for one user.
 *
 * Storage is injected through `TwoFactorStore`, so the durable backend can be chosen separately.
 * The TOTP secret is sealed with the master key before it is stored; a plain-text secret is never
 * persisted. Enrolment is pending until a valid code is confirmed, so an abandoned enrolment never
 * enables 2FA. Each accepted counter is recorded, which rejects a code being replayed.
 */
import { generateSecretBase32, verifyTotp, provisioningUri, isReplay } from './totp';
import { seal, open, SealedSecret } from './secretBox';

export interface TotpRecord {
  status: 'PENDING' | 'ENABLED';
  sealedSecret: SealedSecret;
  lastCounter: number | null;
}

export interface TwoFactorStore {
  getTotp(uid: string): Promise<TotpRecord | null>;
  putTotp(uid: string, record: TotpRecord | null): Promise<void>;
  /**
   * Atomic compare-and-set. Writes `next` only if the stored record still equals `expected`
   * exactly. Returns false when another request changed it first. Replay protection and enrolment
   * depend on this: a plain read-check-write would let two concurrent requests both succeed.
   */
  compareAndSetTotp(uid: string, expected: TotpRecord, next: TotpRecord | null): Promise<boolean>;
}

export interface TotpServiceDeps {
  store: TwoFactorStore;
  masterKey: Buffer;
  issuer: string;
  now: () => number;
}

export async function startTotpEnrolment(
  deps: TotpServiceDeps,
  uid: string,
  accountLabel: string,
): Promise<{ ok: true; secretBase32: string; otpauthUri: string } | { ok: false; reason: string }> {
  const existing = await deps.store.getTotp(uid);
  if (existing?.status === 'ENABLED') return { ok: false, reason: 'ALREADY_ENABLED' };
  const secret = generateSecretBase32();
  await deps.store.putTotp(uid, {
    status: 'PENDING',
    sealedSecret: seal(secret, deps.masterKey),
    lastCounter: null,
  });
  return {
    ok: true,
    secretBase32: secret,
    otpauthUri: provisioningUri(secret, accountLabel, deps.issuer),
  };
}

function decryptSecret(record: TotpRecord, masterKey: Buffer): string {
  return open(record.sealedSecret, masterKey);
}

/** Confirms enrolment with a code from the app. Only then is 2FA turned on. */
export async function confirmTotpEnrolment(
  deps: TotpServiceDeps,
  uid: string,
  code: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const record = await deps.store.getTotp(uid);
  if (!record || record.status !== 'PENDING') return { ok: false, reason: 'NO_PENDING_ENROLMENT' };
  const check = verifyTotp(decryptSecret(record, deps.masterKey), code, deps.now());
  if (!check.ok) return { ok: false, reason: 'INVALID_CODE' };
  const swapped = await deps.store.compareAndSetTotp(uid, record, {
    ...record,
    status: 'ENABLED',
    lastCounter: check.counter,
  });
  return swapped ? { ok: true } : { ok: false, reason: 'CONCURRENT_UPDATE' };
}

/** Second factor at sign-in. Rejects unenrolled users, wrong codes, and replayed codes. */
export async function verifyTotpAtLogin(
  deps: TotpServiceDeps,
  uid: string,
  code: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const record = await deps.store.getTotp(uid);
  if (!record || record.status !== 'ENABLED') return { ok: false, reason: 'NOT_ENROLLED' };
  const check = verifyTotp(decryptSecret(record, deps.masterKey), code, deps.now());
  if (!check.ok) return { ok: false, reason: 'INVALID_CODE' };
  if (isReplay(record.lastCounter, check.counter)) return { ok: false, reason: 'CODE_ALREADY_USED' };
  // Atomic: if a concurrent request already accepted this step, the swap fails and the code is refused.
  const swapped = await deps.store.compareAndSetTotp(uid, record, { ...record, lastCounter: check.counter });
  return swapped ? { ok: true } : { ok: false, reason: 'CODE_ALREADY_USED' };
}

/**
 * Turns 2FA off. Requires a current valid code, so a signed-in session alone cannot remove the
 * second factor. The code is checked and consumed atomically, like a login.
 */
export async function disableTotp(
  deps: TotpServiceDeps,
  uid: string,
  code: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const record = await deps.store.getTotp(uid);
  if (!record || record.status !== 'ENABLED') return { ok: false, reason: 'NOT_ENROLLED' };
  const check = verifyTotp(decryptSecret(record, deps.masterKey), code, deps.now());
  if (!check.ok) return { ok: false, reason: 'INVALID_CODE' };
  if (isReplay(record.lastCounter, check.counter)) return { ok: false, reason: 'CODE_ALREADY_USED' };
  const removed = await deps.store.compareAndSetTotp(uid, record, null);
  return removed ? { ok: true } : { ok: false, reason: 'CONCURRENT_UPDATE' };
}
