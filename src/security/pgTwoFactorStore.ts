/**
 * Postgres-backed store for TOTP records. Every write goes through `compareAndSetTotp`, which
 * updates a row only if its current contents still equal the expected record. Two concurrent
 * requests therefore cannot both accept the same code or both enable enrolment.
 *
 * The table holds sealed secrets only; the TOTP secret is never stored in plain text.
 */
import type { Pool } from 'pg';
import type { TotpRecord, TwoFactorStore } from './totpService';

export const TOTP_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS two_factor_totp (
  uid        TEXT PRIMARY KEY,
  record     JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);`;

/** Minimal query surface, so tests can use an in-memory database with the same SQL. */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
}

export function createPgTwoFactorStore(db: Pool | Queryable): TwoFactorStore {
  return {
    async getTotp(uid) {
      const res = await db.query('SELECT record FROM two_factor_totp WHERE uid = $1', [uid]);
      const row = res.rows[0];
      return row ? (row.record as TotpRecord) : null;
    },

    async putTotp(uid, record) {
      if (record === null) {
        await db.query('DELETE FROM two_factor_totp WHERE uid = $1', [uid]);
        return;
      }
      await db.query(
        `INSERT INTO two_factor_totp (uid, record) VALUES ($1, $2)
         ON CONFLICT (uid) DO UPDATE SET record = EXCLUDED.record, updated_at = now()`,
        [uid, JSON.stringify(record)],
      );
    },

    async compareAndSetTotp(uid, expected, next) {
      const expectedJson = JSON.stringify(expected);
      if (next === null) {
        const res = await db.query(
          'DELETE FROM two_factor_totp WHERE uid = $1 AND record = $2::jsonb',
          [uid, expectedJson],
        );
        return (res.rowCount ?? 0) === 1;
      }
      const res = await db.query(
        'UPDATE two_factor_totp SET record = $3::jsonb, updated_at = now() WHERE uid = $1 AND record = $2::jsonb',
        [uid, expectedJson, JSON.stringify(next)],
      );
      return (res.rowCount ?? 0) === 1;
    },
  };
}
