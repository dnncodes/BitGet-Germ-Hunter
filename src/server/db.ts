// src/server/db.ts
// PostgreSQL connection pool and idempotent schema bootstrap.
// Configuration comes only from environment variables (never committed):
//   DATABASE_URL   postgres://user:password@host:5432/dbname
//   DATABASE_SSL   "true" to require TLS (use when the database is not on a private network)

import { Pool, type QueryResultRow } from 'pg';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS risk_controls (
  user_id                   TEXT PRIMARY KEY,
  kill_switch_engaged       BOOLEAN       NOT NULL DEFAULT FALSE,
  kill_switch_reason        TEXT          NOT NULL DEFAULT '',
  daily_date_utc            TEXT          NOT NULL,
  equity_baseline_usd       NUMERIC(18,2) NOT NULL DEFAULT 0,
  daily_realized_pnl_usd    NUMERIC(18,2) NOT NULL DEFAULT 0,
  daily_unrealized_pnl_usd  NUMERIC(18,2) NOT NULL DEFAULT 0,
  max_daily_drawdown_pct    NUMERIC(6,2)  NOT NULL DEFAULT 5.0,
  circuit_breaker_tripped   BOOLEAN       NOT NULL DEFAULT FALSE,
  updated_at                TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_idempotency (
  user_id     TEXT          NOT NULL,
  client_oid  TEXT          NOT NULL,
  run_id      TEXT          NOT NULL,
  token_id    TEXT          NOT NULL,
  symbol      TEXT          NOT NULL,
  side        TEXT          NOT NULL CHECK (side IN ('buy', 'sell')),
  order_usd   NUMERIC(18,2) NOT NULL,
  status      TEXT          NOT NULL CHECK (status IN ('PENDING', 'EXECUTED', 'FAILED')),
  order_id    TEXT          NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_oid)
);
`;

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

/** Test hook: replaces the pool with a fake exposing `query`. Pass null to restore the real pool. */
export function __setPoolForTests(fake: { query: (...args: any[]) => Promise<any> } | null): void {
  testPool = fake as unknown as Pool | null;
  schemaReady = null;
}

let testPool: Pool | null = null;

export function getPool(): Pool {
  if (testPool) return testPool;
  if (pool) return pool;
  const connectionString = String(process.env.DATABASE_URL || '').trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.');
  }
  pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 4_000,
    statement_timeout: 4_000,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  });
  pool.on('error', (err) => {
    // Idle client errors must not crash the process; queries will surface failures.
    console.error('[db] idle client error:', err.message);
  });
  return pool;
}

/** Creates the tables if they do not exist. Safe to call on every start. */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(SCHEMA_SQL)
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

export async function queryRows<T extends QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function closePool(): Promise<void> {
  if (pool) {
    const current = pool;
    pool = null;
    schemaReady = null;
    await current.end();
  }
}
