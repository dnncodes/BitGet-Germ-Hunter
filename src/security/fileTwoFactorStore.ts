/**
 * File-backed TwoFactorStore for LOCAL TESTING ONLY.
 * It is not suitable for production: it is single-process, and it writes to local disk.
 * It holds only sealed TOTP records (ciphertext, never the plain secret). Writes are atomic
 * (temp file, then rename), and all operations are serialised in-process so compare-and-set is
 * consistent within one server process.
 */
import fs from 'fs';
import path from 'path';
import { TwoFactorStore, TotpRecord } from './totpService';

type Db = Record<string, TotpRecord>;

export function createFileTwoFactorStore(filePath: string): TwoFactorStore {
  let chain: Promise<unknown> = Promise.resolve();

  const serialise = <T>(fn: () => T): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run as Promise<T>;
  };

  const read = (): Db => {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Db) : {};
    } catch {
      return {};
    }
  };

  const write = (db: Db): void => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, filePath);
  };

  return {
    getTotp: (uid) => serialise(() => read()[uid] ?? null),
    putTotp: (uid, record) =>
      serialise(() => {
        const db = read();
        if (record === null) delete db[uid];
        else db[uid] = record;
        write(db);
      }),
    compareAndSetTotp: (uid, expected, next) =>
      serialise(() => {
        const db = read();
        const current = db[uid] ?? null;
        if (JSON.stringify(current) !== JSON.stringify(expected)) return false;
        if (next === null) delete db[uid];
        else db[uid] = next;
        write(db);
        return true;
      }),
  };
}
