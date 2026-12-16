/**
 * Browser-backed key/value store for audit and settings data. Never throws: when storage is
 * unavailable (private mode, quota, disabled), reads return null and writes are dropped, and the
 * caller's own logic decides what that means.
 */
export interface BrowserKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const browserKeyValueStore: BrowserKeyValueStore = {
  getItem: (k: string): string | null => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k: string, v: string): void => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* storage unavailable: nothing is persisted this session */
    }
  },
};
