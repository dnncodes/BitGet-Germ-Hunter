/**
 * Postgres-backed Bitget key store. One row per user; the record column holds only the sealed
 * credentials and the masked key, never plain text.
 */
import type { BitgetKeyRecord, BitgetKeyStore } from './bitgetKeyRecords';

export const BITGET_KEY_TABLE_SQL = `CREATE TABLE IF NOT EXISTS bitget_keys (
  uid TEXT PRIMARY KEY,
  record JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);`;

export interface KeyQueryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<{ record: BitgetKeyRecord }>; rowCount?: number | null }>;
}

export function createPgBitgetKeyStore(db: KeyQueryable): BitgetKeyStore {
  return {
    async get(uid) {
      const res = await db.query('SELECT record FROM bitget_keys WHERE uid = $1', [uid]);
      return res.rows[0]?.record ?? null;
    },
    async put(uid, record) {
      await db.query(
        `INSERT INTO bitget_keys (uid, record, updated_at) VALUES ($1, $2::jsonb, now())
         ON CONFLICT (uid) DO UPDATE SET record = EXCLUDED.record, updated_at = now()`,
        [uid, JSON.stringify(record)],
      );
    },
    async delete(uid) {
      await db.query('DELETE FROM bitget_keys WHERE uid = $1', [uid]);
    },
  };
}
