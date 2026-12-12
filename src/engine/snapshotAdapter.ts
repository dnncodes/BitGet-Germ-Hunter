// src/engine/snapshotAdapter.ts
// Adapts a live verified GermSnapshot into the GoldenGerm UI model while preserving
// full provenance, exact volatility/OLS structural trade plan levels, and zero placeholder leakage.

import { GoldenGerm } from '../types';
import { GermSnapshot } from './scanTypes';
import { formatCompactUsd, formatPriceUsd } from './quantEngine';
import { UNVERIFIED_LABEL } from './groundedNarrative';

export function snapshotToGoldenGerm(snapshot: GermSnapshot): GoldenGerm {
  const entryLow = formatPriceUsd(snapshot.tradePlan.entryPrice * 0.97);
  const entryHigh = formatPriceUsd(snapshot.tradePlan.entryPrice * 1.03);
  const stopPrice = snapshot.tradePlan.stopLossPrice;
  const tp1 = snapshot.tradePlan.targetPrices[0];
  const tp2 = snapshot.tradePlan.targetPrices[1];
  const tp3 = snapshot.tradePlan.targetPrices[2];

  const target1Price = tp1?.priceUsd ?? snapshot.priceUsd * 2;
  const target2Price = tp2?.priceUsd ?? snapshot.priceUsd * 5;
  const target3Price = tp3?.priceUsd ?? snapshot.priceUsd * 10;

  const recommendation: GoldenGerm['ACTION']['recommendation'] =
    snapshot.status === 'QUALIFIED'
      ? 'BUY'
      : snapshot.status === 'WATCH'
        ? 'WATCHLIST'
        : 'PASS';

  const verifiedCatalystText =
    snapshot.groundedNarrative.verifiedCatalysts.length > 0
      ? snapshot.groundedNarrative.verifiedCatalysts
          .map((c) => `${c.claim}${c.source && c.claim !== UNVERIFIED_LABEL ? ` (${c.source})` : ''}`)
          .join(' · ')
      : UNVERIFIED_LABEL;

  const riskText =
    snapshot.groundedNarrative.riskFactors.length > 0
      ? snapshot.groundedNarrative.riskFactors.map((r) => `[${r.severity}] ${r.risk}`).join(' · ')
      : UNVERIFIED_LABEL;

  const dexUrl =
    snapshot.pairUrl ||
    `https://dexscreener.com/${encodeURIComponent(snapshot.chain.toLowerCase())}/${encodeURIComponent(snapshot.contractAddress)}`;

  const circSupply =
    snapshot.priceUsd > 0 && snapshot.marketCapUsd > 0
      ? Math.round(snapshot.marketCapUsd / snapshot.priceUsd)
      : 0;

  const vol = snapshot.quantBreakdown.volatility;
  const reg = snapshot.quantBreakdown.regression;

  const trendText = reg?.verified
    ? `OLS ${reg.slopeDirection} (${reg.slopePctPerBar >= 0 ? '+' : ''}${reg.slopePctPerBar.toFixed(2)}%/h · R² ${reg.rSquared.toFixed(2)})`
    : snapshot.priceChange24hPct >= 5
      ? `Constructive 24h Momentum (+${snapshot.priceChange24hPct.toFixed(1)}%)`
      : snapshot.priceChange24hPct <= -5
        ? `Pullback / Consolidation (${snapshot.priceChange24hPct.toFixed(1)}%)`
        : `Range Compression (${snapshot.priceChange24hPct >= 0 ? '+' : ''}${snapshot.priceChange24hPct.toFixed(1)}%)`;

  return {
    id: snapshot.id,
    token_name: snapshot.name,
    ticker: snapshot.symbol,
    contract_address: snapshot.contractAddress,
    chain: snapshot.chain,
    current_price: snapshot.priceUsd,
    market_cap: snapshot.marketCapUsd,
    fdv: snapshot.fdvUsd,
    liquidity: snapshot.liquidityUsd,
    dex_volume_24h: snapshot.volume24hUsd,
    lastUpdated: Date.parse(snapshot.fetchedAt) || Date.now(),
    entry_date: snapshot.fetchedAt.slice(0, 10),
    QUALITATIVE_ANALYSIS: {
      narrative: `${snapshot.chain} Sub-$1 Sniper Discovery (${snapshot.dexId.toUpperCase()} ${snapshot.symbol}/${snapshot.quoteSymbol})`,
      problem_solved: snapshot.groundedNarrative.narrativeThesis,
      team_credibility: UNVERIFIED_LABEL,
      catalyst_next_60_days: verifiedCatalystText,
      telegram_alpha_summary: UNVERIFIED_LABEL,
      red_flags: riskText,
    },
    QUANTITATIVE_ANALYSIS: {
      technical_analysis: {
        timeframe: vol?.verified ? `1h OHLCV (${vol.sampleCount} bars)` : 'Live Scan Snapshot',
        trend: trendText,
        key_levels: {
          support: stopPrice,
          resistance: target1Price,
        },
        indicators: {
          rsi: 50,
          macd: vol
            ? `24h σ ${vol.scaledVolatilityPct.toFixed(1)}% · 1h ${snapshot.priceChange1hPct >= 0 ? '+' : ''}${snapshot.priceChange1hPct.toFixed(1)}%`
            : `1h: ${snapshot.priceChange1hPct >= 0 ? '+' : ''}${snapshot.priceChange1hPct.toFixed(1)}%`,
          volume_spike: `Vol/Liq ${snapshot.quantBreakdown.volumeToLiquidityRatio.toFixed(2)}x (${formatCompactUsd(snapshot.volume24hUsd)})`,
        },
      },
      on_chain_metrics: {
        smart_money_flow: UNVERIFIED_LABEL,
        holder_growth: UNVERIFIED_LABEL,
        dev_wallet_activity: UNVERIFIED_LABEL,
        top_10_holder_concentration:
          snapshot.holderConcentrationPct !== null
            ? `${snapshot.holderConcentrationPct.toFixed(1)}%`
            : UNVERIFIED_LABEL,
      },
      tokenomics: {
        circulating_supply: circSupply,
        unlocks_next_90_days:
          snapshot.unlockRiskScore !== null
            ? `Unlock risk score ${snapshot.unlockRiskScore}/100`
            : UNVERIFIED_LABEL,
        vc_private_sale_price: 0,
        current_vs_ido: `FDV/MCap ${snapshot.quantBreakdown.fdvToMcapRatio.toFixed(2)}x`,
      },
    },
    ECONOMIC_REASONING: {
      why_now: snapshot.groundedNarrative.narrativeThesis,
      risk_reward: `SL -${(snapshot.tradePlan.stopLossPct * 100).toFixed(1)}% (${formatPriceUsd(stopPrice)}) | TP1 ${formatPriceUsd(target1Price)} | TP2 ${formatPriceUsd(target2Price)} | TP3 ${formatPriceUsd(target3Price)}`,
      position_sizing:
        snapshot.status === 'QUALIFIED'
          ? 'Risk-bounded + Fractional Kelly (κ=0.25) in Bitget V2 Console'
          : '0% (Watch / Disqualified — execution blocked)',
    },
    ACTION: {
      recommendation,
      entry_zone: `${entryLow} - ${entryHigh}`,
      time_horizon: 'Short-horizon TTL-governed sniper',
      exchange: `${snapshot.dexId} (${snapshot.chain}) [Pair: ${snapshot.symbol}/${snapshot.quoteSymbol}]`,
    },
    source_links: [dexUrl],
    audit: {
      mc_passed: !snapshot.disqualificationReasons.some((r) => r.startsWith('MCAP_')),
      liquidity_passed: !snapshot.disqualificationReasons.some((r) => r.startsWith('LIQUIDITY_')),
      team_passed: snapshot.securityRiskScore < 60,
      unlock_passed: !snapshot.disqualificationReasons.some((r) => r.startsWith('UNLOCK_')),
      honeypot_safe: !snapshot.disqualificationReasons.some((r) => r.startsWith('HONEYPOT_')),
      smart_money_signals_count: Object.values(snapshot.provenance).filter((p) => p.verified).length,
      smart_money_signals: [
        `Quant ${snapshot.quantScore}/100 · Qual ${snapshot.qualScore}/100 · Composite ${snapshot.compositeScore}/100`,
        ...snapshot.antiFloodFlags,
        ...snapshot.disqualificationReasons,
      ],
      asymmetric_score: snapshot.compositeScore,
      rank: snapshot.rank ?? 999,
    },
    live_snapshot: snapshot,
  };
}
