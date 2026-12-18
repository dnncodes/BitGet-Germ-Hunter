/**
 * Builds the production TOTP service from the environment.
 *
 * Requires SECRET_BOX_KEY (base64, 32 bytes) and DATABASE_URL. If either is missing or invalid,
 * the provider returns null and the routes answer 503. Nothing falls back to plain-text storage.
 */
import { Pool } from 'pg';
import { loadMasterKey } from '../security/secretBox';
import { createPgTwoFactorStore, TOTP_TABLE_SQL } from '../security/pgTwoFactorStore';
import type { TotpServiceDeps } from '../security/totpService';

export function createTwoFactorServiceProvider(env: NodeJS.ProcessEnv = process.env): () => Promise<TotpServiceDeps | null> {
  let ready: Promise<TotpServiceDeps | null> | null = null;

  const build = async (): Promise<TotpServiceDeps | null> => {
    let masterKey: Buffer;
    try {
      masterKey = loadMasterKey(env.SECRET_BOX_KEY);
    } catch (error) {
      console.warn('[2fa] disabled:', error instanceof Error ? error.message : 'invalid key');
      return null;
    }
    if (!env.DATABASE_URL) {
      console.warn('[2fa] disabled: DATABASE_URL is not set');
      return null;
    }
    const pool = new Pool({ connectionString: env.DATABASE_URL, max: 5 });
    await pool.query(TOTP_TABLE_SQL);
    return {
      store: createPgTwoFactorStore(pool),
      masterKey,
      issuer: 'GERM Hunter',
      now: () => Date.now(),
    };
  };

  // Built once. A failed build is retried on the next request rather than cached as "disabled".
  return async () => {
    if (!ready) {
      ready = build().catch((error) => {
        console.error('[2fa] setup failed', error instanceof Error ? error.name : 'unknown');
        ready = null;
        return null;
      });
    }
    return ready;
  };
}
