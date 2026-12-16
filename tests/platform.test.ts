import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpotInstrument, parseCatalogue, diffRegistry, mapInstrumentStatus } from '../src/bitget/instrumentRegistry';
import { normalizeCandles, alignToInterval } from '../src/bitget/candles';
import { makeTokenId, findSymbolCollisions } from '../src/identity/tokenId';
import { assessTokenSafety, applySecurityOverride, SafetyCheck } from '../src/security/tokenSafety';
import { nextStage, canGenerateScore, STAGES, StageRecord } from '../src/discovery/stages';
import { applyVerifications, canOfferBuy, INITIAL_CHAINS, ChainEntry, emptyCapabilities } from '../src/wallet/capabilities';
import { validatePlugin, RateLimiter, mayReceiveAccountData, PluginDescriptor } from '../src/mcp/pluginRegistry';
import { planBeginnerBuy, BudgetInputs } from '../src/beginner/budget';
import { walkForwardSplits, performanceMetrics, applyCosts, discoveryPrecisionRecall } from '../src/backtest/walkForward';
import { computePosition, unrealizedPnl, LedgerEntry } from '../src/portfolio/pnl';

const NOW = '2026-12-16T00:00:00.000Z';
const close = (a: number | null | undefined, b: number, eps = 1e-6) => {
  assert.notEqual(a, null);
  assert.ok(Math.abs((a as number) - b) <= eps, `expected ${b}, got ${a}`);
};

// ---------- Bitget instrument registry ----------

test('instrument: valid row parses; only explicit "online" is TRADABLE', () => {
  const r = parseSpotInstrument(
    { symbol: 'btcusdt', baseCoin: 'BTC', quoteCoin: 'USDT', status: 'online', pricePrecision: '2', quantityPrecision: 6, minTradeUSDT: '1' },
    NOW
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.symbol, 'BTCUSDT');
  assert.equal(r.value.status, 'TRADABLE');
  assert.equal(r.value.minTradeUsdt, 1);
  assert.equal(mapInstrumentStatus('halt'), 'SUSPENDED');
  assert.equal(mapInstrumentStatus('weird-new-status'), 'UNKNOWN', 'unknown status must never be treated as tradable');
});

test('instrument: invalid precision and symbols are rejected, not guessed', () => {
  assert.equal(parseSpotInstrument({ symbol: 'BTCUSDT', baseCoin: 'BTC', quoteCoin: 'USDT', status: 'online', pricePrecision: 2.5, quantityPrecision: 6 }, NOW).ok, false);
  assert.equal(parseSpotInstrument({ symbol: 'btc-usdt', baseCoin: 'BTC', quoteCoin: 'USDT', status: 'online', pricePrecision: 2, quantityPrecision: 6 }, NOW).ok, false);
});

test('catalogue: duplicates and invalid rows are reported; diff finds listings, delistings, status changes', () => {
  const row = (sym: string, status = 'online') => ({ symbol: sym, baseCoin: sym.slice(0, -4), quoteCoin: 'USDT', status, pricePrecision: 2, quantityPrecision: 4 });
  const a = parseCatalogue([row('AAAAUSDT'), row('BBBBUSDT'), row('AAAAUSDT'), { symbol: 'x' }], NOW);
  assert.equal(a.instruments.size, 2);
  assert.equal(a.rejected.length, 2);
  const b = parseCatalogue([row('BBBBUSDT', 'halt'), row('CCCCUSDT')], NOW);
  const d = diffRegistry(a.instruments, b.instruments);
  assert.deepEqual(d.listed, ['CCCCUSDT']);
  assert.deepEqual(d.delisted, ['AAAAUSDT']);
  assert.deepEqual(d.statusChanged, [{ symbol: 'BBBBUSDT', from: 'TRADABLE', to: 'SUSPENDED' }]);
});

// ---------- candles ----------

test('candles: invalid OHLC rejected, duplicates keep last, ascending, gaps reported', () => {
  const H = 3_600_000;
  const t0 = Date.UTC(2026, 0, 1);
  const rows = [
    [t0, 10, 11, 9, 10.5, 100, 1000],
    [t0 + H, 10, 9, 8, 9, 50, 500], // high < close: invalid
    [t0 + 2 * H, 10, 12, 9, 11, 60, 600],
    [t0 + 2 * H, 10, 13, 9, 12, 70, 700], // duplicate: this one wins
    [t0 + 5 * H, 11, 12, 10, 11.5, 80, 800], // gap of 3 bars
  ];
  const r = normalizeCandles(rows, H);
  assert.equal(r.invalidRows, 1);
  assert.equal(r.duplicatesDropped, 1);
  assert.equal(r.candles.length, 3);
  assert.equal(r.candles[1].close, 12);
  // The rejected row at t0+H leaves a real hole, so both holes are reported.
  assert.deepEqual(r.gaps, [[t0, t0 + 2 * H], [t0 + 2 * H, t0 + 5 * H]]);
  assert.equal(alignToInterval(t0 + 1234, H), t0);
});

// ---------- identity & collisions ----------

test('token identity: EVM lower-cased; invalid addresses and chain ids rejected', () => {
  const ok = makeTokenId('eip155:8453', '0x1111111111111111111111111111111111111111');
  assert.ok(ok.ok);
  const mixed = makeTokenId('eip155:8453', '0xAbCdEf0123456789AbCdEf0123456789AbCdEf01');
  assert.ok(mixed.ok && mixed.id.contract === '0xabcdef0123456789abcdef0123456789abcdef01');
  assert.equal(makeTokenId('eip155:8453', '0x1234').ok, false);
  assert.equal(makeTokenId('base', '0x1111111111111111111111111111111111111111').ok, false);
});

test('symbol collisions are detected across different identities', () => {
  const a = makeTokenId('eip155:8453', '0x1111111111111111111111111111111111111111');
  const b = makeTokenId('eip155:56', '0x2222222222222222222222222222222222222222');
  if (!a.ok || !b.ok) throw new Error('fixture');
  const items = [
    { symbol: 'PEPE', id: a.id },
    { symbol: 'pepe', id: b.id },
    { symbol: 'ETH', id: a.id },
  ];
  const c = findSymbolCollisions(items);
  assert.ok(c.has('PEPE'));
  assert.equal(c.has('ETH'), false);
});

// ---------- security ----------

const pass = (id: string): SafetyCheck => ({ id, required: true, outcome: 'PASS', evidence: { source: 'GoPlus', retrievedAt: NOW } });

test('security: all required checks passed with evidence → VERIFIED', () => {
  const a = assessTokenSafety([pass('honeypot'), pass('tax')]);
  assert.equal(a.verdict, 'VERIFIED_SECURITY_CHECK');
});

test('security: an unsourced PASS does not count', () => {
  const a = assessTokenSafety([{ id: 'honeypot', required: true, outcome: 'PASS' }]);
  assert.equal(a.verdict, 'WARNING_PARTIAL_VERIFICATION');
});

test('security: missing required check → partial, and absence of findings is not a pass', () => {
  const a = assessTokenSafety([pass('honeypot'), { id: 'mint_authority', required: true, outcome: 'UNVERIFIED' }]);
  assert.equal(a.verdict, 'WARNING_PARTIAL_VERIFICATION');
  assert.deepEqual(a.unverifiedRequired, ['mint_authority']);
  const o = applySecurityOverride(90, a);
  assert.equal(o.displayScore, 60);
  assert.equal(o.shortlistEligible, false);
});

test('security: a critical failure overrides any score', () => {
  const a = assessTokenSafety([pass('honeypot'), { id: 'honeypot_sim', required: true, outcome: 'CRITICAL', evidence: { source: 'sim', retrievedAt: NOW } }]);
  assert.equal(a.verdict, 'CRITICAL_RISK_FAILED_CHECK');
  const o = applySecurityOverride(99, a);
  assert.equal(o.displayScore, null);
  assert.equal(o.shortlistEligible, false);
});

// ---------- discovery stages ----------

test('stages: the first stage is NEW_CONTRACT_DETECTED and order is enforced', () => {
  assert.equal(nextStage([]), STAGES[0]);
  const bad: StageRecord[] = [{ stage: 'TOKENOMICS_ASSESSED', completedAt: NOW, evidenceSource: 'x' }];
  assert.throws(() => nextStage(bad));
});

test('stages: a score cannot be generated without completed security screening', () => {
  const recs: StageRecord[] = STAGES.slice(0, 5).map((s) => ({ stage: s, completedAt: NOW, evidenceSource: 'x' }));
  assert.equal(canGenerateScore(recs).ok, false);
  const withSec: StageRecord[] = STAGES.slice(0, 6).map((s) => ({ stage: s, completedAt: NOW, evidenceSource: 'x' }));
  assert.equal(canGenerateScore(withSec).ok, true);
});

// ---------- wallet capabilities ----------

test('capabilities default to UNVERIFIED; no Buy without verified quote, signing and broadcast', () => {
  const base = INITIAL_CHAINS[1];
  assert.equal(base.capabilities.SWAP_QUOTE, 'UNVERIFIED');
  assert.equal(canOfferBuy(base), false);
});

test('capabilities: a verification without a source is ignored', () => {
  const chain: ChainEntry = {
    ...INITIAL_CHAINS[1],
    verifications: [
      { capability: 'SWAP_QUOTE', status: 'VERIFIED', source: '', verifiedAt: NOW },
      { capability: 'TRANSACTION_SIGNING', status: 'VERIFIED', source: 'doc', verifiedAt: NOW },
      { capability: 'TRANSACTION_BROADCAST', status: 'VERIFIED', source: 'doc', verifiedAt: NOW },
    ],
  };
  const applied = applyVerifications(chain);
  assert.equal(applied.capabilities.SWAP_QUOTE, 'UNVERIFIED');
  assert.equal(canOfferBuy(applied), false);
  const withQuote = applyVerifications({
    ...chain,
    verifications: [...chain.verifications, { capability: 'SWAP_QUOTE', status: 'VERIFIED', source: 'doc', verifiedAt: NOW }],
  });
  assert.equal(canOfferBuy(withQuote), true);
  assert.deepEqual(Object.keys(emptyCapabilities()).length, 12);
});

// ---------- plugin governance ----------

const plugin = (over: Partial<PluginDescriptor> = {}): PluginDescriptor => ({
  id: 'coingecko',
  purpose: 'market data cross-check',
  source: 'https://www.coingecko.com/en/api',
  version: '1.0.0',
  permissions: ['PUBLIC_MARKET'],
  dataClass: 'PUBLIC_MARKET',
  rateLimitPerMinute: 30,
  authMethod: 'API_KEY_SERVER',
  license: 'APPROVED',
  ...over,
});

test('plugins: unlicensed plugin rejected; approved public plugin accepted', () => {
  assert.equal(validatePlugin(plugin({ license: 'UNASSESSED' })).ok, false);
  assert.equal(validatePlugin(plugin()).ok, true);
});

test('plugins: private account data needs consent, authentication and the owner', () => {
  const priv = plugin({ dataClass: 'PRIVATE_ACCOUNT', permissions: ['PRIVATE_ACCOUNT'], authMethod: 'OAUTH_USER' });
  assert.equal(validatePlugin(priv).ok, false);
  const consented = { ...priv, userConsentGranted: true };
  assert.equal(validatePlugin(consented).ok, true);
  assert.equal(mayReceiveAccountData(consented, 'user-a', 'user-b'), false);
  assert.equal(mayReceiveAccountData(consented, 'user-a', 'user-a'), true);
});

test('rate limiter: token bucket refills deterministically', () => {
  const rl = new RateLimiter(2, 0);
  assert.equal(rl.tryTake(0), true);
  assert.equal(rl.tryTake(0), true);
  assert.equal(rl.tryTake(0), false);
  assert.equal(rl.tryTake(30_000), true, 'half a minute refills one token at 2/min');
  assert.equal(rl.tryTake(30_000), false);
});

// ---------- beginner $100 ----------

const budgetBase: BudgetInputs = {
  budgetUsd: 100,
  midPriceUsd: 2,
  minOrderUsd: 1,
  quantityPrecision: 2,
  takerFeeRate: 0.001,
  spreadBps: 0,
  slippage: 0,
};

test('beginner: unknown fee or spread → CANNOT_EVALUATE (no hidden defaults)', () => {
  assert.equal(planBeginnerBuy({ ...budgetBase, takerFeeRate: null }).status, 'CANNOT_EVALUATE');
  assert.equal(planBeginnerBuy({ ...budgetBase, spreadBps: null }).status, 'CANNOT_EVALUATE');
  assert.equal(planBeginnerBuy({ ...budgetBase, minOrderUsd: null }).status, 'CANNOT_EVALUATE');
});

test('beginner: $100 at $2 with 0.1% fee buys 49.95 lots; cost fits the budget', () => {
  const p = planBeginnerBuy(budgetBase);
  assert.equal(p.status, 'OK');
  close(p.quantity, 49.95, 1e-9);
  close(p.costUsd, 99.9999, 1e-6);
  close(p.remainingCashUsd, 0.0001, 1e-6);
  close(p.breakEvenExitPriceUsd, (2 * 1.001) / 0.999, 1e-9);
  const up100 = p.scenarios!.find((s) => s.move === 1.0)!;
  close(up100.pnlUsd, 49.95 * 4 * 0.999 - 99.9999, 1e-6);
  const down50 = p.scenarios!.find((s) => s.move === -0.5)!;
  close(down50.pnlUsd, 49.95 * 1 * 0.999 - 99.9999, 1e-6);
});

test('beginner: budget below minimum is reported, not silently bought', () => {
  assert.equal(planBeginnerBuy({ ...budgetBase, budgetUsd: 5, minOrderUsd: 10 }).status, 'BELOW_MINIMUM');
});

// ---------- walk-forward & metrics ----------

test('walk-forward: train always precedes test; test windows do not overlap when step ≥ test', () => {
  const s = walkForwardSplits(10, 4, 2, 2);
  assert.equal(s.length, 3);
  assert.deepEqual(s[0], { train: [0, 4], test: [4, 6] });
  for (const sp of s) assert.ok(sp.train[1] <= sp.test[0], 'no look-ahead');
  for (let i = 1; i < s.length; i++) assert.ok(s[i].test[0] >= s[i - 1].test[1], 'test windows do not overlap');
});

test('metrics: max drawdown and zero Sharpe for a symmetric ±10% pair', () => {
  const m = performanceMetrics([0.1, -0.1], 252);
  close(m.totalReturn, -0.01, 1e-12);
  close(m.maxDrawdown, 0.1, 1e-12);
  close(m.sharpe as number, 0, 1e-12);
});

test('costs are applied before metrics', () => {
  const r = applyCosts([0.01, 0.01], [1, 0], 0.002);
  close(r[0], 0.008, 1e-12);
  close(r[1], 0.01, 1e-12);
});

test('precision/recall against realized winners', () => {
  const pr = discoveryPrecisionRecall(new Set(['A', 'B', 'C', 'D']), new Set(['A', 'E']));
  close(pr.precision, 0.25, 1e-12);
  close(pr.recall, 0.5, 1e-12);
});

// ---------- portfolio ----------

const ledger: LedgerEntry[] = [
  { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 10, priceUsd: 2, timestamp: '2026-01-01T00:00:00Z' },
  { kind: 'TRADE', side: 'BUY', venue: 'bitget:spot', quantity: 10, priceUsd: 4, timestamp: '2026-01-02T00:00:00Z' },
  { kind: 'TRADE', side: 'SELL', venue: 'bitget:spot', quantity: 5, priceUsd: 5, timestamp: '2026-01-03T00:00:00Z' },
  { kind: 'TRANSFER_OUT', transferId: 't1', venue: 'bitget:spot', quantity: 5, timestamp: '2026-01-04T00:00:00Z' },
  { kind: 'TRANSFER_IN', transferId: 't1', venue: 'chain:eip155:8453', quantity: 5, timestamp: '2026-01-04T00:00:01Z' },
];

test('portfolio: average cost, realized P&L and venue allocation without double counting', () => {
  const p = computePosition(ledger);
  close(p.quantity, 15, 1e-12);
  close(p.averageCostUsd, 3, 1e-12);
  close(p.realizedPnlUsd, 10, 1e-12);
  close(p.byVenue['bitget:spot'], 10, 1e-12);
  close(p.byVenue['chain:eip155:8453'], 5, 1e-12);
  close(unrealizedPnl(p, 4) as number, 15, 1e-12);
  assert.equal(unrealizedPnl(p, null), null, 'a missing mark is never assumed');
});

test('portfolio: a duplicated transfer leg is counted once', () => {
  const dup = [...ledger, ledger[3]];
  const p = computePosition(dup);
  close(p.byVenue['bitget:spot'], 10, 1e-12);
});

test('portfolio: a transfer without an id is excluded and warned', () => {
  const p = computePosition([{ kind: 'TRANSFER_IN', venue: 'x', quantity: 1, timestamp: NOW }]);
  assert.ok(p.warnings.some((w) => w.includes('transfer without id')));
});
