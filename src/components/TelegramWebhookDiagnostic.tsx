import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Zap,
  Clock,
  Server,
  AlertTriangle,
} from 'lucide-react';
import { haptic } from '../utils/hapticFeedback';
import { getFirebaseIdToken } from '../firebase';

interface DiagnosticResult {
  status: 'idle' | 'checking' | 'connected' | 'unconfigured' | 'failed';
  statusCode?: number;
  latencyMs?: number;
  botUsername?: string | null;
  chatIdConfigured?: boolean;
  webhookConfigured?: boolean;
  pendingUpdateCount?: number;
  lastChecked?: number;
  message: string;
  error?: string;
}

export const TelegramWebhookDiagnostic: React.FC = () => {
  const [diagnostic, setDiagnostic] = useState<DiagnosticResult>({
    status: 'checking',
    message: 'Verifying server-side Telegram Bot API configuration (getMe / getWebhookInfo)...',
  });
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [timeAgo, setTimeAgo] = useState<string>('checking...');

  const handlePingWebhook = useCallback(async (userTriggered = false) => {
    setIsPinging(true);
    if (userTriggered) {
      haptic.triggerVisualFlash('btn-ping-telegram-webhook', 'gold');
      haptic.playTerminalBlip('click');
    }

    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        throw new Error('Sign in is required to run the Telegram diagnostic.');
      }
      const res = await fetch('/api/telegram-webhook-ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({}),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        if (userTriggered) haptic.playTerminalBlip('success');
        setDiagnostic({
          status: 'connected',
          statusCode: data.statusCode || 200,
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
          botUsername: data.botUsername || null,
          chatIdConfigured: Boolean(data.chatIdConfigured),
          webhookConfigured: Boolean(data.webhookConfigured),
          pendingUpdateCount: typeof data.pendingUpdateCount === 'number' ? data.pendingUpdateCount : 0,
          lastChecked: Date.now(),
          message:
            data.message ||
            `Telegram Bot @${data.botUsername || 'configured'} verified via server-side API.`,
        });
      } else if (data.configured === false) {
        setDiagnostic({
          status: 'unconfigured',
          statusCode: data.statusCode || res.status,
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
          chatIdConfigured: Boolean(data.chatIdConfigured),
          lastChecked: Date.now(),
          message:
            data.message ||
            'Server TELEGRAM_BOT_TOKEN is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
        });
      } else {
        if (userTriggered) haptic.playTerminalBlip('fail');
        setDiagnostic({
          status: 'failed',
          statusCode: data.statusCode || res.status,
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
          lastChecked: Date.now(),
          error: data.error || data.message || 'Telegram Bot API handshake failed.',
          message: data.message || 'Failed to verify Telegram Bot API from server.',
        });
      }
    } catch (err: any) {
      if (userTriggered) haptic.playTerminalBlip('fail');
      setDiagnostic({
        status: 'failed',
        statusCode: 500,
        lastChecked: Date.now(),
        error: err?.message || 'Network error reaching /api/telegram-webhook-ping.',
        message: 'Could not reach server Telegram diagnostic endpoint.',
      });
    } finally {
      setIsPinging(false);
    }
  }, []);

  useEffect(() => {
    handlePingWebhook(false);
  }, [handlePingWebhook]);

  useEffect(() => {
    const updateTicker = () => {
      if (!diagnostic.lastChecked) {
        setTimeAgo('pending');
        return;
      }
      const diffSec = Math.floor((Date.now() - diagnostic.lastChecked) / 1000);
      if (diffSec < 5) setTimeAgo('just now');
      else if (diffSec < 60) setTimeAgo(`${diffSec}s ago`);
      else setTimeAgo(`${Math.floor(diffSec / 60)}m ago`);
    };
    updateTicker();
    const timer = setInterval(updateTicker, 3000);
    return () => clearInterval(timer);
  }, [diagnostic.lastChecked]);

  return (
    <div id="telegram-webhook-diagnostic-panel" className="bg-[#121212] border border-[#333] p-3 sm:p-4 font-mono text-xs space-y-3">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[#222]">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="flex items-center space-x-1.5 shrink-0">
            {diagnostic.status === 'connected' ? (
              <div className="w-3 h-3 rounded-full bg-[#00FF41]" />
            ) : diagnostic.status === 'unconfigured' ? (
              <div className="w-3 h-3 rounded-full bg-amber-400" />
            ) : diagnostic.status === 'failed' ? (
              <div className="w-3 h-3 rounded-full bg-red-500" />
            ) : (
              <div className="w-3 h-3 rounded-full bg-yellow-400 animate-pulse" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-white uppercase text-xs sm:text-sm tracking-tight truncate">
                Server-Side Telegram Bot API Health
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-bold border uppercase ${
                  diagnostic.status === 'connected'
                    ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/50'
                    : diagnostic.status === 'unconfigured'
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/50'
                    : diagnostic.status === 'failed'
                    ? 'bg-red-500/10 text-red-400 border-red-500/50'
                    : 'bg-[#1A1A1A] text-gray-300 border-[#333]'
                }`}
              >
                {diagnostic.status === 'connected'
                  ? 'CONNECTED'
                  : diagnostic.status === 'unconfigured'
                  ? 'ENV NOT CONFIGURED'
                  : diagnostic.status === 'failed'
                  ? 'HANDSHAKE FAILED'
                  : 'CHECKING'}
              </span>
            </div>

            <p className="text-[10px] text-gray-400 mt-0.5 flex flex-wrap items-center gap-1.5">
              <Clock className="w-2.5 h-2.5 text-gray-500 shrink-0" />
              <span>Checked {timeAgo}</span>
              {typeof diagnostic.latencyMs === 'number' && (
                <>
                  <span className="text-gray-600">•</span>
                  <span className={diagnostic.status === 'connected' ? 'text-[#00FF41]' : 'text-gray-400'}>
                    {diagnostic.latencyMs}ms RTT
                  </span>
                </>
              )}
              {diagnostic.statusCode && (
                <>
                  <span className="text-gray-600">•</span>
                  <span className="text-gray-400">HTTP {diagnostic.statusCode}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          id="btn-ping-telegram-webhook"
          type="button"
          onClick={() => handlePingWebhook(true)}
          disabled={isPinging}
          className="px-3 py-1.5 bg-[#D4AF37] hover:bg-[#c5a02f] text-black font-bold text-[11px] transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
          <span>{isPinging ? 'CHECKING BOT...' : 'VERIFY BOT API'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
        <div className="bg-black/60 p-2 border border-[#222] flex flex-col justify-between">
          <span className="text-gray-500 uppercase">Bot Identity</span>
          <div className="flex items-center space-x-1.5 mt-1 font-bold">
            {diagnostic.status === 'connected' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
                <span className="text-[#00FF41] truncate">@{diagnostic.botUsername || 'verified'}</span>
              </>
            ) : diagnostic.status === 'unconfigured' ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-amber-300">Unconfigured</span>
              </>
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                <span className="text-red-400">Unavailable</span>
              </>
            )}
          </div>
        </div>

        <div className="bg-black/60 p-2 border border-[#222] flex flex-col justify-between">
          <span className="text-gray-500 uppercase">Measured RTT</span>
          <div className="flex items-center space-x-1.5 mt-1 font-bold">
            <Zap className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="text-white">
              {typeof diagnostic.latencyMs === 'number' ? `${diagnostic.latencyMs} ms` : '—'}
            </span>
          </div>
        </div>

        <div className="bg-black/60 p-2 border border-[#222] flex flex-col justify-between">
          <span className="text-gray-500 uppercase">Target Chat Secret</span>
          <div className="flex items-center space-x-1.5 mt-1 font-bold">
            <Server className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className={diagnostic.chatIdConfigured ? 'text-[#00FF41]' : 'text-amber-300'}>
              {diagnostic.chatIdConfigured ? 'TELEGRAM_CHAT_ID Set' : 'Not Set'}
            </span>
          </div>
        </div>

        <div className="bg-black/60 p-2 border border-[#222] flex flex-col justify-between">
          <span className="text-gray-500 uppercase">Secret Isolation</span>
          <div className="flex items-center space-x-1.5 mt-1 font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41] shrink-0" />
            <span className="text-[#00FF41]">Server-Only Env</span>
          </div>
        </div>
      </div>

      <div
        className={`p-2 border text-[11px] flex items-center justify-between ${
          diagnostic.status === 'connected'
            ? 'bg-[#00FF41]/5 border-[#00FF41]/30 text-gray-300'
            : diagnostic.status === 'unconfigured'
            ? 'bg-amber-950/20 border-amber-500/40 text-amber-200'
            : 'bg-red-950/20 border-red-500/40 text-red-300'
        }`}
      >
        <div className="flex items-center space-x-2 min-w-0">
          <span className="font-bold text-white shrink-0">&gt; STATUS:</span>
          <span className="truncate">
            {diagnostic.error || diagnostic.message}
          </span>
        </div>
      </div>
    </div>
  );
};
