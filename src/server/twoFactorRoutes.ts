/**
 * HTTP routes for authenticator-app (TOTP) second factor.
 *
 * Every route requires a verified Firebase user. The second factor is enforced by the service
 * layer (src/security/totpService.ts); these handlers only map input and outcomes to HTTP.
 * Dependencies are injected so the routes can be tested without Firebase or a database.
 */
import type express from 'express';
import type { TotpServiceDeps } from '../security/totpService';
import { startTotpEnrolment, confirmTotpEnrolment, verifyTotpAtLogin, disableTotp } from '../security/totpService';
import type { StepUpGrants } from '../security/tradingSecondFactor';

export interface TwoFactorAuthUser {
  uid: string;
  email: string | null;
}

export interface TwoFactorRouteDeps {
  authenticate: (req: express.Request) => Promise<TwoFactorAuthUser | null>;
  /** Returns null when 2FA is not configured (no master key or no database). */
  getService: () => Promise<TotpServiceDeps | null>;
  limiter: express.RequestHandler;
  /** Issued when a code is confirmed or verified; trading checks it. */
  grants: StepUpGrants;
}

const CODE_PATTERN = /^\d{6}$/;

/** Maps service reasons to HTTP status codes. Unknown reasons are treated as conflicts. */
const REASON_STATUS: Record<string, number> = {
  INVALID_CODE: 401,
  CODE_ALREADY_USED: 409,
  CONCURRENT_UPDATE: 409,
  ALREADY_ENABLED: 409,
  NO_PENDING_ENROLMENT: 409,
  NOT_ENROLLED: 409,
};

function sendReason(res: express.Response, reason: string): void {
  res.status(REASON_STATUS[reason] ?? 409).json({ ok: false, reason });
}

export function registerTwoFactorRoutes(app: express.Express, deps: TwoFactorRouteDeps): void {
  // Wraps a handler with auth, 2FA configuration check, and error handling.
  const guarded =
    (handler: (req: express.Request, res: express.Response, svc: TotpServiceDeps, user: TwoFactorAuthUser) => Promise<unknown>) =>
    async (req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const user = await deps.authenticate(req);
        if (!user) {
          res.status(401).json({ ok: false, reason: 'UNAUTHENTICATED' });
          return;
        }
        const svc = await deps.getService();
        if (!svc) {
          res.status(503).json({ ok: false, reason: 'TWO_FACTOR_NOT_CONFIGURED' });
          return;
        }
        await handler(req, res, svc, user);
      } catch (error) {
        // Never echo internal error text, which may contain configuration detail.
        console.error('[2fa] request failed', error instanceof Error ? error.name : 'unknown');
        if (!res.headersSent) res.status(500).json({ ok: false, reason: 'INTERNAL_ERROR' });
      }
    };

  const codeFrom = (req: express.Request): string | null => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    return CODE_PATTERN.test(code) ? code : null;
  };

  app.get(
    '/api/2fa/totp/status',
    deps.limiter,
    guarded(async (_req, res, svc, user) => {
      const record = await svc.store.getTotp(user.uid);
      res.json({ ok: true, enabled: record?.status === 'ENABLED', pending: record?.status === 'PENDING' });
    }),
  );

  // Returns the secret once, so the app can be set up. Enrolment is pending until confirmed.
  app.post(
    '/api/2fa/totp/enrol/start',
    deps.limiter,
    guarded(async (_req, res, svc, user) => {
      const result = await startTotpEnrolment(svc, user.uid, user.email ?? user.uid);
      if (result.ok === false) return sendReason(res, result.reason);
      res.json({ ok: true, secretBase32: result.secretBase32, otpauthUri: result.otpauthUri });
    }),
  );

  app.post(
    '/api/2fa/totp/enrol/confirm',
    deps.limiter,
    guarded(async (req, res, svc, user) => {
      const code = codeFrom(req);
      if (!code) return res.status(400).json({ ok: false, reason: 'INVALID_FORMAT' });
      const result = await confirmTotpEnrolment(svc, user.uid, code);
      if (result.ok === false) return sendReason(res, result.reason);
      deps.grants.grant(user.uid);
      res.json({ ok: true, enabled: true });
    }),
  );

  // Second-factor check for an enabled user. A code is accepted once.
  app.post(
    '/api/2fa/totp/verify',
    deps.limiter,
    guarded(async (req, res, svc, user) => {
      const code = codeFrom(req);
      if (!code) return res.status(400).json({ ok: false, reason: 'INVALID_FORMAT' });
      const result = await verifyTotpAtLogin(svc, user.uid, code);
      if (result.ok === false) return sendReason(res, result.reason);
      deps.grants.grant(user.uid);
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/2fa/totp/disable',
    deps.limiter,
    guarded(async (req, res, svc, user) => {
      const code = codeFrom(req);
      if (!code) return res.status(400).json({ ok: false, reason: 'INVALID_FORMAT' });
      const result = await disableTotp(svc, user.uid, code);
      if (result.ok === false) return sendReason(res, result.reason);
      deps.grants.revoke(user.uid);
      res.json({ ok: true, enabled: false });
    }),
  );
}
