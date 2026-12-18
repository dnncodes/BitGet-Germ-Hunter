/**
 * Per-user Bitget credential routes. Saving or deleting keys needs a current authenticator-app
 * window (checked by the caller). The status route returns only the masked key.
 */
import type express from 'express';
import {
  validateCredentials,
  sealCredentials,
  BitgetKeyStore,
} from '../security/bitgetKeyRecords';
import type { TradingSecondFactorResult } from '../security/tradingSecondFactor';

export interface BitgetKeyRouteDeps {
  authenticate: (req: express.Request) => Promise<{ uid: string } | null>;
  /** Returns null when storage is not configured; routes then fail closed. */
  getKeyStore: () => Promise<{ store: BitgetKeyStore; masterKey: Buffer } | null>;
  checkSecondFactor: (uid: string) => Promise<TradingSecondFactorResult>;
  limiter: express.RequestHandler;
}

export function registerBitgetKeyRoutes(app: express.Express, deps: BitgetKeyRouteDeps): void {
  const auth = async (req: express.Request, res: express.Response): Promise<{ uid: string } | null> => {
    res.setHeader('Cache-Control', 'no-store');
    const user = await deps.authenticate(req);
    if (!user) {
      res.status(401).json({ success: false, reason: 'UNAUTHENTICATED' });
      return null;
    }
    return user;
  };

  app.get('/api/bitget/keys', deps.limiter, async (req, res) => {
    try {
      const user = await auth(req, res);
      if (!user) return;
      const keys = await deps.getKeyStore();
      if (!keys) return res.status(503).json({ success: false, reason: 'KEY_STORAGE_NOT_CONFIGURED' });
      const record = await keys.store.get(user.uid);
      res.json({ success: true, saved: record !== null, maskedKey: record?.maskedKey ?? null, updatedAt: record?.updatedAt ?? null });
    } catch {
      res.status(500).json({ success: false, reason: 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/bitget/keys', deps.limiter, async (req, res) => {
    try {
      const user = await auth(req, res);
      if (!user) return;
      const second = await deps.checkSecondFactor(user.uid);
      if (second.ok === false) return res.status(second.status).json({ success: false, reason: second.reason });
      const valid = validateCredentials(req.body);
      if (valid.ok === false) return res.status(400).json({ success: false, reason: valid.reason });
      const keys = await deps.getKeyStore();
      if (!keys) return res.status(503).json({ success: false, reason: 'KEY_STORAGE_NOT_CONFIGURED' });
      const record = sealCredentials(user.uid, valid.value, keys.masterKey);
      await keys.store.put(user.uid, record);
      res.json({ success: true, saved: true, maskedKey: record.maskedKey, updatedAt: record.updatedAt });
    } catch {
      res.status(500).json({ success: false, reason: 'INTERNAL_ERROR' });
    }
  });

  app.delete('/api/bitget/keys', deps.limiter, async (req, res) => {
    try {
      const user = await auth(req, res);
      if (!user) return;
      const second = await deps.checkSecondFactor(user.uid);
      if (second.ok === false) return res.status(second.status).json({ success: false, reason: second.reason });
      const keys = await deps.getKeyStore();
      if (!keys) return res.status(503).json({ success: false, reason: 'KEY_STORAGE_NOT_CONFIGURED' });
      await keys.store.delete(user.uid);
      res.json({ success: true, saved: false });
    } catch {
      res.status(500).json({ success: false, reason: 'INTERNAL_ERROR' });
    }
  });
}
