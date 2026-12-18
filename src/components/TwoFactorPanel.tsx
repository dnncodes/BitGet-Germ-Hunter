import { useEffect, useState } from 'react';
import { subscribeToAuth, getFirebaseIdToken } from '../firebase';
import type { User } from 'firebase/auth';

type Status = { enabled: boolean; pending: boolean } | null;

const REASON_TEXT: Record<string, string> = {
  UNAUTHENTICATED: 'Sign in to manage two-factor authentication.',
  TWO_FACTOR_NOT_CONFIGURED: 'Two-factor authentication is not configured on the server yet. Live trading stays off.',
  INVALID_FORMAT: 'Enter the 6-digit code from your authenticator app.',
  INVALID_CODE: 'That code is not valid. Check the time on your phone and try the current code.',
  CODE_ALREADY_USED: 'That code was already used. Wait for the next code.',
  CONCURRENT_UPDATE: 'Another request changed this. Try again.',
  ALREADY_ENABLED: 'Two-factor authentication is already on.',
  NO_PENDING_ENROLMENT: 'Start setup first.',
  NOT_ENROLLED: 'Set up the authenticator app first.',
  INTERNAL_ERROR: 'Something went wrong on the server. Try again.',
};

async function callApi(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const token = await getFirebaseIdToken();
  if (!token) return { ok: false, status: 401, data: { reason: 'UNAUTHENTICATED' } };
  const res = await fetch(path, {
    method: body === undefined && path.endsWith('/status') ? 'GET' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

function reasonText(reason: unknown): string {
  return typeof reason === 'string' && REASON_TEXT[reason] ? REASON_TEXT[reason] : 'Request failed. Try again.';
}

export function TwoFactorPanel() {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => subscribeToAuth(setUser), []);

  const refresh = async () => {
    const r = await callApi('/api/2fa/totp/status');
    if (r.ok) setStatus({ enabled: Boolean(r.data.enabled), pending: Boolean(r.data.pending) });
    else setStatus(null);
  };

  useEffect(() => {
    if (user) void refresh();
    else setStatus(null);
  }, [user]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const startSetup = () =>
    run(async () => {
      const r = await callApi('/api/2fa/totp/enrol/start', {});
      if (!r.ok) return setMessage(reasonText(r.data.reason));
      setSetup({ secret: String(r.data.secretBase32), uri: String(r.data.otpauthUri) });
      setCode('');
      await refresh();
    });

  const submit = (path: string, success: string, after?: () => void) =>
    run(async () => {
      const r = await callApi(path, { code });
      if (!r.ok) return setMessage(reasonText(r.data.reason));
      setCode('');
      setMessage(success);
      after?.();
      await refresh();
    });

  if (!user) {
    return (
      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300">
        <h3 className="font-semibold text-white">Two-factor authentication</h3>
        <p className="mt-1">Sign in to set up your authenticator app. Live trading needs it.</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">Two-factor authentication</h3>
        <span
          className={
            status?.enabled ? 'text-emerald-400' : 'text-amber-400'
          }
        >
          {status === null ? 'Checking…' : status.enabled ? 'Authenticator app on' : 'Not set up'}
        </span>
      </div>

      {status && !status.enabled && (
        <div className="mt-3 space-y-3">
          <p>
            Live trading requires an authenticator app (Google Authenticator, 1Password, Authy or similar). Start setup, add the key
            below to the app, then enter the 6-digit code it shows.
          </p>
          {!setup && (
            <button type="button" disabled={busy} onClick={startSetup} className="rounded-lg bg-emerald-500 px-3 py-2 font-medium text-black disabled:opacity-50">
              Start setup
            </button>
          )}
          {setup && (
            <div className="space-y-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-400">Setup key</div>
                <code className="block break-all rounded bg-black/40 p-2 font-mono text-white">{setup.secret}</code>
              </div>
              <p className="text-xs text-slate-400">Choose “enter a setup key” in your app and paste this key. Time-based, 6 digits, 30 seconds.</p>
            </div>
          )}
          {(setup || status.pending) && (
            <div className="flex gap-2">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-32 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-white"
              />
              <button
                type="button"
                disabled={busy || code.length !== 6}
                onClick={() => submit('/api/2fa/totp/enrol/confirm', 'Authenticator app is on. Trading windows now need a code.', () => setSetup(null))}
                className="rounded-lg bg-emerald-500 px-3 py-2 font-medium text-black disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          )}
        </div>
      )}

      {status?.enabled && (
        <div className="mt-3 space-y-3">
          <p>Live trading opens for 15 minutes after you enter a current code, then asks again.</p>
          <div className="flex flex-wrap gap-2">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-32 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-white"
            />
            <button
              type="button"
              disabled={busy || code.length !== 6}
              onClick={() => submit('/api/2fa/totp/verify', 'Trading window open for 15 minutes.')}
              className="rounded-lg bg-emerald-500 px-3 py-2 font-medium text-black disabled:opacity-50"
            >
              Open trading window
            </button>
            <button
              type="button"
              disabled={busy || code.length !== 6}
              onClick={() => submit('/api/2fa/totp/disable', 'Two-factor authentication turned off.')}
              className="rounded-lg border border-red-500/40 px-3 py-2 text-red-300 disabled:opacity-50"
            >
              Turn off
            </button>
          </div>
        </div>
      )}

      {message && <p role="status" className="mt-3 text-white">{message}</p>}
    </section>
  );
}
