/**
 * Builds the encrypted Bitget key store from the environment. Requires SECRET_BOX_KEY and
 * DATABASE_URL; otherwise returns null and the routes fail closed with 503.
 */
import { Pool } from 'pg';
import { loadMasterKey } from '../security/secretBox';
import { createPgBitgetKeyStore, BITGET_KEY_TABLE_SQL } from '../security/pgBitgetKeyStore';
import type { BitgetKeyStore } from '../security/bitgetKeyRecords';

export function createBitgetKeyServiceProvider(env: NodeJS.ProcessEnv = process.env): () => Promise<{ store: BitgetKeyStore; masterKey: Buffer } | null> {
  let ready: Promise<{ store: BitgetKeyStore; masterKey: Buffer } | null> | null = null;
  const build = async () => {
    let masterKey: Buffer;
    try {
      masterKey = loadMasterKey(env.SECRET_BOX_KEY);
    } catch {
      return null;
    }
    if (!env.DATABASE_URL) return null;
    const pool = new Pool({ connectionString: env.DATABASE_URL, max: 5 });
    await pool.query(BITGET_KEY_TABLE_SQL);
    return { store: createPgBitgetKeyStore(pool), masterKey };
  };
  return async () => {
    if (!ready) {
      ready = build().catch(() => {
        ready = null;
        return null;
      });
    }
    return ready;
  };
}
