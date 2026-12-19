// Frozen candidate builder for audit regression tests. Values default to a QUALIFYING token;
// tests override only the field under test.
import type { RawTokenCandidate } from '../../src/engine/scanTypes';

export const NOW_MS = Date.parse('2026-12-19T12:00:00.000Z');

export function makeCandidate(overrides: Partial<RawTokenCandidate> = {}): RawTokenCandidate {
  const closes = Array.from({ length: 30 }, (_, i) => 0.5 * (1 + 0.01 * Math.sin(i)));
  return {
    tokenId: 'base_0x1111111111111111111111111111111111111111',
    symbol: 'TEST',
    name: 'Test Token',
    chain: 'Base',
    contractAddress: '0x1111111111111111111111111111111111111111',
    pairAddress: '0xpair',
    quoteSymbol: 'WETH',
    dexId: 'uniswap',
    fetchedAt: new Date(NOW_MS).toISOString(),
    priceUsd: 0.5,
    secondaryPriceUsd: null,
    priceChange1hPct: 1,
    priceChange24hPct: 5,
    priceChange7dPct: null,
    volume1hUsd: null,
    volume24hUsd: 60_000,
    liquidityUsd: 400_000,
    marketCapUsd: 20_000_000,
    fdvUsd: 25_000_000,
    buys24h: 100,
    sells24h: 90,
    holderConcentrationPct: 10,
    unlockRiskScore: null,
    securityRiskScore: 10,
    securityAuditStatus: 'VERIFIED',
    isHoneypot: false,
    candleCloses: closes,
    candleLows: closes.map((c) => c * 0.98),
    candleHighs: closes.map((c) => c * 1.02),
    candleVolumes: [],
    candleSource: 'Live 1h OHLCV',
    provenance: {},
    discoveryOrigin: 'DEXSCREENER_BOOST',
    ...overrides,
  };
}
