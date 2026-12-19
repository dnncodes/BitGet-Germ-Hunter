// P0-1 end-to-end replay: runs the REAL ingestion path (runLiveScan -> hydrateCandidates) with
// fetch stubbed to observed responses. Runs on the pre-fix baseline too, which is what gives the
// venue bug a genuine red result rather than an import error.
import test from 'node:test';
import assert from 'node:assert/strict';

const AEON_BASE = '0xBf8E8f0e8866a7052F948C16508644347c57aba3';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// Observed on 2026-12-19: Base AEON DEX price 0.00004172; Bitget AEONUSDT 0.01449.
function stubFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = String(typeof input === 'string' ? input : input?.url ?? input);
    if (url.startsWith('https://api.dexscreener.com/token-boosts')) {
      return json([{ chainId: 'base', tokenAddress: AEON_BASE }]);
    }
    if (url.startsWith('https://api.dexscreener.com/token-profiles')) return json([]);
    if (url.startsWith('https://api.geckoterminal.com/')) return json({ data: [] });
    if (url.startsWith('https://api.bitget.com/api/v2/spot/market/tickers')) {
      return json({ code: '00000', data: [{ symbol: 'AEONUSDT', lastPr: '0.01449' }] });
    }
    if (url.startsWith('https://api.dexscreener.com/tokens/v1/base/')) {
      return json([
        {
          chainId: 'base',
          dexId: 'uniswap',
          url: 'https://dexscreener.com/base/aeon',
          pairAddress: '0xpair',
          baseToken: { address: AEON_BASE, symbol: 'AEON', name: 'AEON' },
          quoteToken: { symbol: 'WETH' },
          priceUsd: '0.00004172',
          liquidity: { usd: 516311 },
          volume: { h24: 300000 },
          priceChange: { h1: 0, h6: 0, h24: 0 },
          marketCap: 4172346,
          fdv: 4172346,
          txns: { h24: { buys: 10, sells: 9 } },
        },
      ]);
    }
    return json({ error: 'stubbed upstream unavailable' }, 500); // GoPlus, Finnhub, Gemini: fail closed
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

test('P0-1 end-to-end: ticker-only AEON collision does not claim a Bitget listing', async () => {
  const restore = stubFetch();
  try {
    const mod: any = await import('../src/server/liveScanWorker');
    const { snapshots } = await mod.runLiveScan({ trigger: 'MANUAL', watchlist: [] });
    const aeon = snapshots.find((s: any) => s.symbol === 'AEON');
    assert.ok(aeon, 'AEON must be in the replayed universe');
    assert.deepEqual(aeon.verifiedExchangeListings, [], 'Base AEON must not inherit Bitget AEONUSDT');
    assert.equal(aeon.secondaryPriceUsd, null, 'no CEX price may be attached by ticker');
  } finally {
    restore();
  }
});
