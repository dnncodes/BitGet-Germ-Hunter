// Audit v3.2 red-green tests. Each P0 patch has one negative (old-behaviour) assertion and one positive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveAuthDisplayState } from '../src/utils/authDisplayState';
import { gateSizingOnVolatility, computeLogReturnVolatility } from '../src/engine/quantEngine';
import { DiagnosticBackoff, DIAGNOSTIC_BACKOFF_CAP_MS } from '../src/utils/diagnosticBackoff';

// ---- P0-A split-brain: one derived state drives banner and terminal -------

test('P0-A: unauthenticated real-account flag shows no balance and a single DISCONNECTED label', () => {
  const s = deriveAuthDisplayState({ isRealAccount: true, diagnosticStatus: 'Disconnected' });
  assert.equal(s.mode, 'DISCONNECTED');
  assert.equal(s.showBalance, false);
  assert.equal(s.label, 'STATE: DISCONNECTED (HANDSHAKE REQUIRED)');
});

test('P0-A: live label and balance only when the diagnostic passes', () => {
  const s = deriveAuthDisplayState({ isRealAccount: true, diagnosticStatus: 'Protected' });
  assert.equal(s.mode, 'LIVE');
  assert.equal(s.showBalance, true);
  assert.equal(s.label, 'LIVE ACCOUNT LINKED');
});

test('P0-A: a LIVE flag with a failed diagnostic never reports LIVE', () => {
  const s = deriveAuthDisplayState({ isRealAccount: true, diagnosticStatus: 'Warning' });
  assert.notEqual(s.mode, 'LIVE');
  assert.equal(s.showBalance, false);
});

test('P0-A: demo mode never shows a live label', () => {
  const s = deriveAuthDisplayState({ isRealAccount: false, diagnosticStatus: 'Sandbox' });
  assert.equal(s.mode, 'DEMO');
  assert.equal(s.showBalance, true); // demo balances are local and labelled DEMO
  assert.equal(s.label, 'DEMO SIMULATION (ZERO RISK)');
});

// ---- P0-B volatility: N < 12 blocks sizing, unverified never shows a number --

test('P0-B: N = 0 (no bars) blocks sizing with zero size and an UNVERIFIED reason', () => {
  const vol = computeLogReturnVolatility([], { horizonHours: 24, fallback1hPct: 0, fallback24hPct: 0 });
  assert.equal(vol.verified, false);
  const gate = gateSizingOnVolatility(vol);
  assert.equal(gate.allowed, false);
  assert.equal(gate.sizeMultiplier, 0);
  assert.match(gate.reason, /UNVERIFIED/);
});

test('P0-B: fewer than 12 verified bars blocks sizing', () => {
  const closes = Array.from({ length: 8 }, (_, i) => 1 + i * 0.01);
  const vol = computeLogReturnVolatility(closes, { horizonHours: 24 });
  const gate = gateSizingOnVolatility(vol);
  assert.equal(gate.allowed, false);
});

test('P0-B: the proxy fallback 7.50% constant never reaches the gate as a usable sigma', () => {
  const vol = computeLogReturnVolatility([], { horizonHours: 24, fallback1hPct: 0, fallback24hPct: 0 });
  // The old fallback floor is 6.0 x 1.25 = 7.5. The gate must not allow sizing from it.
  assert.equal(gateSizingOnVolatility(vol).allowed, false);
});

test('P0-B: 12 or more verified bars allow sizing', () => {
  const closes = Array.from({ length: 30 }, (_, i) => 1 + Math.sin(i) * 0.02 + i * 0.001);
  const vol = computeLogReturnVolatility(closes, { horizonHours: 24, candleSource: 'test' });
  assert.equal(vol.verified, true);
  const gate = gateSizingOnVolatility(vol);
  assert.equal(gate.allowed, true);
  assert.equal(gate.sizeMultiplier, 1);
});

// ---- P0-C diagnostic backoff: no retry storm while unauthenticated -----------

test('P0-C: first failure allows retry immediately, then intervals grow exponentially', () => {
  let now = 0;
  const b = new DiagnosticBackoff(() => now);
  assert.equal(b.shouldAttempt(), true);
  b.recordFailure();
  assert.equal(b.shouldAttempt(), false);
  now = 10_000;
  assert.equal(b.shouldAttempt(), true); // 10s after the first failure
  b.recordFailure();
  now = 10_000 + 10_000;
  assert.equal(b.shouldAttempt(), false); // second wait doubles to 20s
  now = 10_000 + 20_000;
  assert.equal(b.shouldAttempt(), true);
});

test('P0-C: backoff is capped at five minutes', () => {
  let now = 0;
  const b = new DiagnosticBackoff(() => now);
  for (let i = 0; i < 30; i++) {
    b.recordFailure();
    now += DIAGNOSTIC_BACKOFF_CAP_MS + 1;
  }
  b.recordFailure();
  assert.ok(b.currentDelayMs() <= DIAGNOSTIC_BACKOFF_CAP_MS);
});

test('P0-C: success resets the backoff', () => {
  let now = 0;
  const b = new DiagnosticBackoff(() => now);
  b.recordFailure();
  b.recordFailure();
  b.recordSuccess();
  assert.equal(b.shouldAttempt(), true);
  assert.equal(b.currentDelayMs(), 0);
});
