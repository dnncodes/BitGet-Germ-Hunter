// src/engine/groundedNarrative.ts
// Strict zero-hallucination narrative contract, clean 6-line Telegram Sniper Record builder,
// deterministic clientOid + Bitget Dashboard deep-link generator, post-generation validator,
// composite ranker, and alert deduplication key builder.

import {
  AlertTier,
  DEFAULT_SCAN_CONFIG,
  GermSnapshot,
  GroundedNarrative,
  RiskFactor,
  ScanConfig,
  VerifiedCatalyst,
} from './scanTypes';
import { clamp, formatCompactUsd, formatPriceUsd } from './quantEngine';
import { applyCompositeCompletenessCap } from './compositeCap';

export const UNVERIFIED_LABEL = 'Unverified / Not in feed';

const DEFAULT_APP_URL = 'https://dnn-golden-germ-hunter.vercel.app';

/**
 * Pure deterministic FNV-1a 32-bit hex digest (browser + Node safe) for idempotent Bitget clientOid.
 */
export function buildDeterministicClientOid(runId: string, tokenId: string): string {
  const input = `${runId}|${tokenId}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  return `ggh_snipe_${hex}`;
}

export function resolveAppBaseUrl(overrideUrl?: string): string {
  const raw =
    overrideUrl ||
    (typeof process !== 'undefined' && process.env?.APP_URL) ||
    (typeof window !== 'undefined' && window.location?.origin) ||
    DEFAULT_APP_URL;
  const trimmed = String(raw || DEFAULT_APP_URL).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(trimmed)) return DEFAULT_APP_URL;
  return trimmed;
}

export function buildBitgetExecutionUrl(
  snapshot: Pick<GermSnapshot, 'runId' | 'tokenId'>,
  overrideBaseUrl?: string
): { url: string; clientOid: string } {
  const baseUrl = resolveAppBaseUrl(overrideBaseUrl);
  const clientOid = buildDeterministicClientOid(snapshot.runId, snapshot.tokenId);
  const params = new URLSearchParams({
    tab: 'bitget',
    snipeRunId: snapshot.runId,
    tokenId: snapshot.tokenId,
    clientOid,
  });
  return {
    url: `${baseUrl}/?${params.toString()}`,
    clientOid,
  };
}

/**
 * Formats the exact standardized 6-line clean Telegram Sniper Record bound strictly
 * to verified snapshot fields, deterministic σ / OLS slope / SL / TP1-TP3, and Bitget dashboard link.
 */
export function buildCleanTelegramSniperRecord(
  snapshot: GermSnapshot,
  config: ScanConfig = DEFAULT_SCAN_CONFIG,
  overrideBaseUrl?: string
): { text: string; bitgetExecutionUrl: string; clientOid: string } {
  const entryStr = formatPriceUsd(snapshot.tradePlan.entryPrice);
  const stopStr = formatPriceUsd(snapshot.tradePlan.stopLossPrice);
  const stopPct = (snapshot.tradePlan.stopLossPct * 100).toFixed(1).replace(/\.0$/, '');

  const tp1 = snapshot.tradePlan.targetPrices[0];
  const tp2 = snapshot.tradePlan.targetPrices[1];
  const tp3 = snapshot.tradePlan.targetPrices[2];

  const tp1Str = tp1 ? formatPriceUsd(tp1.priceUsd) : formatPriceUsd(snapshot.priceUsd * 2);
  const tp2Str = tp2 ? formatPriceUsd(tp2.priceUsd) : formatPriceUsd(snapshot.priceUsd * 5);
  const tp3Str = tp3 ? formatPriceUsd(tp3.priceUsd) : formatPriceUsd(snapshot.priceUsd * 10);

  const ceilingStr = `$${config.maxPriceUsd.toFixed(2)}`;
  const priceGatePass = snapshot.priceUsd > 0 && snapshot.priceUsd <= config.maxPriceUsd;
  const priceGateLabel = priceGatePass ? 'PASS' : 'FAIL';

  const vol = snapshot.quantBreakdown.volatility;
  // P0 (audit): an unverified volatility is never printed as a number. The fallback is a floor
  // (e.g. max(...,6.0) x 1.25 = 7.5%), so a figure would look measured when it is not.
  const volLabel = vol ? (vol.verified ? `${vol.scaledVolatilityPct.toFixed(1)}%` : 'UNVERIFIED') : 'N/A';

  const reg = snapshot.quantBreakdown.regression;
  const slopeDir = reg && reg.verified
    ? `${reg.slopeDirection} (${reg.slopePctPerBar >= 0 ? '+' : ''}${reg.slopePctPerBar.toFixed(2)}%/h)`
    : 'UNVERIFIED';

  const gateSummary =
    snapshot.status === 'QUALIFIED'
      ? `PASS · Risk ${snapshot.securityRiskScore}/100${snapshot.verifiedExchangeListings.includes('Bitget') ? ' · Bitget Spot' : ''}`
      : `${snapshot.status} · ${snapshot.disqualificationReasons[0]?.split(':')[0] || 'GATE_BLOCKED'}`;

  const utcTime = snapshot.fetchedAt.replace('T', ' ').slice(0, 19) + ' UTC';
  const { url: bitgetExecutionUrl, clientOid } = buildBitgetExecutionUrl(snapshot, overrideBaseUrl);

  const text = [
    `🎯 GOLDEN GERM SNIPER | $${snapshot.symbol} (${snapshot.chain})`,
    `• Price: ${entryStr} (<= ${ceilingStr} Gate: ${priceGateLabel}) | Liq: ${formatCompactUsd(snapshot.liquidityUsd)} | MCap: ${formatCompactUsd(snapshot.marketCapUsd)}`,
    `• Quant: Score ${snapshot.quantScore}/100 | σ: ${volLabel} | Trend Slope: ${slopeDir}`,
    `• Risk & Targets: SL ${stopStr} (-${stopPct}%) | TP1 ${tp1Str} | TP2 ${tp2Str} | TP3 ${tp3Str}`,
    `• Audit & Status: ${gateSummary} | Run: ${snapshot.runId} (${utcTime})`,
    `⚡ Execute on Bitget: ${bitgetExecutionUrl}`,
  ].join('\n');

  return { text, bitgetExecutionUrl, clientOid };
}

export interface GroundedPromptInput {
  runId: string;
  fetchedAtUtc: string;
  expiresAtUtc: string;
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string;
  pairAddress: string;
  pairLabel: string;
  dexId: string;
  status: string;
  priceUsd: number;
  priceFormatted: string;
  priceChange1hPct: number;
  priceChange24hPct: number;
  priceChange7dPct: number | null;
  volume24hUsd: number;
  liquidityUsd: number;
  marketCapUsd: number;
  fdvUsd: number;
  quantScore: number;
  quantBreakdown: GermSnapshot['quantBreakdown'];
  holderConcentrationPct: number | null;
  unlockRiskScore: number | null;
  securityRiskScore: number;
  sourceDivergencePct: number | null;
  antiFloodFlags: string[];
  disqualificationReasons: string[];
  tradePlan: {
    entryPriceFormatted: string;
    stopLossPct: number;
    stopLossFormatted: string;
    targets: Array<{ label: string; multiplier: number; priceFormatted: string }>;
  };
  verifiedCatalystsInFeed: VerifiedCatalyst[];
  verifiedExchangeListings: string[];
  verifiedSources: string[];
}

export function buildGroundedPromptPayload(
  snapshot: GermSnapshot,
  verifiedCatalysts: VerifiedCatalyst[] = snapshot.groundedNarrative?.verifiedCatalysts || []
): GroundedPromptInput {
  return {
    runId: snapshot.runId,
    fetchedAtUtc: snapshot.fetchedAt,
    expiresAtUtc: snapshot.expiresAt,
    symbol: snapshot.symbol,
    name: snapshot.name,
    chain: snapshot.chain,
    contractAddress: snapshot.contractAddress,
    pairAddress: snapshot.pairAddress,
    pairLabel: `${snapshot.symbol}/${snapshot.quoteSymbol}`,
    dexId: snapshot.dexId,
    status: snapshot.status,
    priceUsd: snapshot.priceUsd,
    priceFormatted: formatPriceUsd(snapshot.priceUsd),
    priceChange1hPct: snapshot.priceChange1hPct,
    priceChange24hPct: snapshot.priceChange24hPct,
    priceChange7dPct: snapshot.priceChange7dPct,
    volume24hUsd: snapshot.volume24hUsd,
    liquidityUsd: snapshot.liquidityUsd,
    marketCapUsd: snapshot.marketCapUsd,
    fdvUsd: snapshot.fdvUsd,
    quantScore: snapshot.quantScore,
    quantBreakdown: snapshot.quantBreakdown,
    holderConcentrationPct: snapshot.holderConcentrationPct,
    unlockRiskScore: snapshot.unlockRiskScore,
    securityRiskScore: snapshot.securityRiskScore,
    sourceDivergencePct: snapshot.sourceDivergencePct,
    antiFloodFlags: snapshot.antiFloodFlags,
    disqualificationReasons: snapshot.disqualificationReasons,
    tradePlan: {
      entryPriceFormatted: formatPriceUsd(snapshot.tradePlan.entryPrice),
      stopLossPct: Number((snapshot.tradePlan.stopLossPct * 100).toFixed(1)),
      stopLossFormatted: formatPriceUsd(snapshot.tradePlan.stopLossPrice),
      targets: snapshot.tradePlan.targetPrices.map((t, idx) => ({
        label: t.label || `TP${idx + 1}`,
        multiplier: t.multiplier,
        priceFormatted: formatPriceUsd(t.priceUsd),
      })),
    },
    verifiedCatalystsInFeed: verifiedCatalysts,
    verifiedExchangeListings: snapshot.verifiedExchangeListings,
    verifiedSources: Object.entries(snapshot.provenance)
      .filter(([, p]) => p.verified)
      .map(([field, p]) => `${field}:${p.source}`),
  };
}

/**
 * Deterministic narrative & clean 6-line Telegram Sniper Record derived strictly from verified snapshot fields.
 * Used as baseline and automatic fallback if Gemini is unavailable or fails hallucination checks.
 */
export function buildDeterministicNarrative(
  snapshot: GermSnapshot,
  verifiedCatalysts: VerifiedCatalyst[] = [],
  config: ScanConfig = DEFAULT_SCAN_CONFIG,
  overrideBaseUrl?: string
): GroundedNarrative {
  const entryStr = formatPriceUsd(snapshot.tradePlan.entryPrice);
  const riskFactors: RiskFactor[] = [];

  if (snapshot.sourceDivergencePct !== null && snapshot.sourceDivergencePct > config.maxSourceDivergencePct) {
    riskFactors.push({
      risk: `Cross-venue CEX/DEX divergence of ${snapshot.sourceDivergencePct.toFixed(1)}% (> ${config.maxSourceDivergencePct}% ceiling).`,
      severity: 'CRITICAL',
    });
  } else if (snapshot.sourceDivergencePct !== null && snapshot.sourceDivergencePct > 2.5) {
    riskFactors.push({
      risk: `Moderate CEX/DEX spread of ${snapshot.sourceDivergencePct.toFixed(1)}% detected.`,
      severity: 'MEDIUM',
    });
  }

  if (snapshot.antiFloodFlags.length > 0) {
    riskFactors.push({
      risk: `Short-term velocity warning: ${snapshot.antiFloodFlags[0]}`,
      severity: snapshot.antiFloodFlags.length >= 2 ? 'HIGH' : 'MEDIUM',
    });
  }

  if (snapshot.quantBreakdown.fdvToMcapRatio > 2.5) {
    riskFactors.push({
      risk: `FDV/MCap dilution overhang at ${snapshot.quantBreakdown.fdvToMcapRatio.toFixed(2)}x.`,
      severity: snapshot.quantBreakdown.fdvToMcapRatio > config.maxFdvToMcapRatio ? 'HIGH' : 'MEDIUM',
    });
  }

  if (snapshot.holderConcentrationPct === null) {
    riskFactors.push({
      risk: `Top-10 holder concentration: ${UNVERIFIED_LABEL}.`,
      severity: 'LOW',
    });
  }
  if (snapshot.unlockRiskScore === null) {
    riskFactors.push({
      risk: `Vesting / unlock schedule: ${UNVERIFIED_LABEL}.`,
      severity: 'LOW',
    });
  }
  if (riskFactors.length === 0) {
    riskFactors.push({
      risk: 'Standard short-horizon sub-$1 altcoin volatility and liquidity slippage risk.',
      severity: 'LOW',
    });
  }

  const catalysts: VerifiedCatalyst[] =
    verifiedCatalysts.length > 0
      ? verifiedCatalysts
      : [
          {
            claim: UNVERIFIED_LABEL,
            source: 'No verified external catalyst feed ingested for this scan run',
            timeframe: 'N/A',
          },
        ];

  const verifiedFieldCount = Object.values(snapshot.provenance).filter((p) => p.verified).length;
  const hasRealCatalysts = verifiedCatalysts.length > 0;
  const hasVerifiedCandles = Boolean(snapshot.quantBreakdown.volatility?.verified);
  const qualScore = Math.round(
    clamp(
      42 +
        Math.min(verifiedFieldCount, 5) * 6 +
        (hasVerifiedCandles ? 8 : 0) +
        (hasRealCatalysts ? 10 : 0) -
        snapshot.antiFloodFlags.length * 8 -
        (snapshot.securityRiskScore > 30 ? 15 : 0),
      15,
      92
    )
  );

  const pairLabel = `${snapshot.symbol}/${snapshot.quoteSymbol}`;
  const volNote = snapshot.quantBreakdown.volatility
    ? `24h σ ${snapshot.quantBreakdown.volatility.scaledVolatilityPct.toFixed(1)}%`
    : 'σ unverified';
  const slopeNote = snapshot.quantBreakdown.regression?.verified
    ? `OLS ${snapshot.quantBreakdown.regression.slopeDirection}`
    : 'OLS unverified';

  const narrativeThesis = `${snapshot.name} ($${snapshot.symbol}) on ${snapshot.chain} (${snapshot.dexId} ${pairLabel}) trades at ${entryStr} with ${formatCompactUsd(snapshot.marketCapUsd)} MCap, ${formatCompactUsd(snapshot.liquidityUsd)} liquidity, VLV ${snapshot.quantBreakdown.volumeToLiquidityRatio.toFixed(2)}x, ${volNote}, and ${slopeNote} (Quant ${snapshot.quantScore}/100).`;

  const cleanTelegram = buildCleanTelegramSniperRecord(snapshot, config, overrideBaseUrl);

  return {
    narrativeThesis,
    verifiedCatalysts: catalysts,
    riskFactors,
    qualScore,
    telegramSummary: cleanTelegram.text,
    bitgetExecutionUrl: cleanTelegram.bitgetExecutionUrl,
    clientOid: cleanTelegram.clientOid,
    modelUsed: 'deterministic-verified',
    generatedAt: snapshot.fetchedAt,
    validationPassed: true,
    strippedClaims: [],
  };
}

const KNOWN_EXCHANGES = [
  'binance',
  'coinbase',
  'bithumb',
  'upbit',
  'okx',
  'bybit',
  'kraken',
  'kucoin',
  'bitget',
  'gate.io',
];

const KNOWN_LEGACY_HALLUCINATION_TERMS = [
  'smesh',
  'sentient mesh',
  'nxusd',
  'hypr',
  'deepmind',
  'trail of bits',
  'polychain',
  'delphi digital',
  '18 days away',
  'sept 2',
  '19 tagged smart money',
];

function inspectTextForHallucinations(
  text: string,
  snapshot: GermSnapshot,
  allowedDollarNumbers: number[]
): string[] {
  const issues: string[] = [];
  if (!text || typeof text !== 'string') return issues;
  const lower = text.toLowerCase();
  const symUpper = snapshot.symbol.toUpperCase();
  const quoteUpper = snapshot.quoteSymbol.toUpperCase();
  const allowedTickers = new Set([symUpper, quoteUpper, 'USD', 'USDT', 'USDC', 'WETH', 'ETH', 'SOL', 'BTC', 'BNB']);

  for (const banned of KNOWN_LEGACY_HALLUCINATION_TERMS) {
    if (lower.includes(banned) && !snapshot.name.toLowerCase().includes(banned) && symUpper !== banned.toUpperCase()) {
      issues.push(`Foreign or legacy template token/claim detected: "${banned}"`);
    }
  }

  const tickerMatches = text.matchAll(/\$([A-Z][A-Z0-9]{1,11})\b/g);
  for (const match of tickerMatches) {
    const found = match[1].toUpperCase();
    if (!allowedTickers.has(found)) {
      issues.push(`Foreign ticker "$${found}" does not match active snapshot "$${symUpper}"`);
    }
  }

  const pairMatches = text.matchAll(/\b([A-Z][A-Z0-9]{1,10})\/(WETH|ETH|USDC|USDT|SOL|USD|BNB)\b/g);
  for (const match of pairMatches) {
    const base = match[1].toUpperCase();
    if (base !== symUpper) {
      issues.push(`Mismatched trading pair "${match[0]}" (expected "${symUpper}/${quoteUpper}")`);
    }
  }

  const verifiedExchangesLower = snapshot.verifiedExchangeListings.map((e) => e.toLowerCase());
  for (const ex of KNOWN_EXCHANGES) {
    if (
      lower.includes(ex) &&
      !verifiedExchangesLower.some((ve) => ve.includes(ex)) &&
      !snapshot.dexId.toLowerCase().includes(ex)
    ) {
      issues.push(`Unverified exchange mention "${ex}" absent from snapshot feed`);
    }
  }

  const catalystTextLower = (snapshot.groundedNarrative?.verifiedCatalysts || [])
    .map((c) => `${c.claim} ${c.timeframe}`.toLowerCase())
    .join(' ');
  const monthDatePattern =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b/gi;
  const dateMatches = text.match(monthDatePattern) || [];
  for (const dm of dateMatches) {
    if (!catalystTextLower.includes(dm.toLowerCase())) {
      issues.push(`Unverified calendar date "${dm}" not present in snapshot feeds`);
    }
  }

  const priceMatches = text.matchAll(/\$([0-9]+(?:\.[0-9]+)?)(?![KMBkmb\d])/g);
  for (const match of priceMatches) {
    const num = parseFloat(match[1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    const matchesAllowed = allowedDollarNumbers.some((allowed) => {
      if (allowed <= 0) return false;
      return Math.abs(num - allowed) / allowed <= 0.03;
    });
    if (!matchesAllowed) {
      issues.push(`Unverified dollar price "${match[0]}" inconsistent with snapshot tradePlan`);
    }
  }

  return issues;
}

export interface GroundedValidationResult {
  narrative: GroundedNarrative;
  validationPassed: boolean;
  strippedClaims: string[];
}

/**
 * Post-generation anti-hallucination guardrail for Gemini structured JSON output.
 * Always locks telegramSummary to the deterministic 6-line clean Telegram Sniper Record
 * so alerts never suffer number drift, stale dates, or broken Bitget links.
 */
export function validateGroundedNarrative(
  raw: Partial<GroundedNarrative> | null | undefined,
  snapshot: GermSnapshot,
  modelUsed = 'gemini-4-hydrogen',
  config: ScanConfig = DEFAULT_SCAN_CONFIG,
  overrideBaseUrl?: string
): GroundedValidationResult {
  const fallback = buildDeterministicNarrative(
    snapshot,
    snapshot.groundedNarrative?.verifiedCatalysts?.filter((c) => c.claim !== UNVERIFIED_LABEL) || [],
    config,
    overrideBaseUrl
  );

  if (!raw || typeof raw !== 'object') {
    return {
      narrative: fallback,
      validationPassed: false,
      strippedClaims: ['Empty or invalid LLM JSON payload; reverted to deterministic verified output.'],
    };
  }

  const allowedDollarNumbers = [
    snapshot.priceUsd,
    snapshot.tradePlan.entryPrice,
    snapshot.tradePlan.stopLossPrice,
    ...snapshot.tradePlan.targetPrices.map((t) => t.priceUsd),
    snapshot.marketCapUsd,
    snapshot.liquidityUsd,
    snapshot.volume24hUsd,
    snapshot.fdvUsd,
    config.maxPriceUsd,
  ].filter((n) => Number.isFinite(n) && n > 0);

  const strippedClaims: string[] = [];

  const rawThesis = typeof raw.narrativeThesis === 'string' ? raw.narrativeThesis.trim() : '';
  const thesisIssues = inspectTextForHallucinations(rawThesis, snapshot, allowedDollarNumbers);
  const safeThesis =
    rawThesis.length >= 20 && thesisIssues.length === 0
      ? rawThesis
      : (strippedClaims.push(...thesisIssues.map((i) => `[thesis] ${i}`)), fallback.narrativeThesis);

  const safeCatalysts: VerifiedCatalyst[] = [];
  if (Array.isArray(raw.verifiedCatalysts)) {
    for (const item of raw.verifiedCatalysts) {
      if (!item || typeof item.claim !== 'string') continue;
      const issues = inspectTextForHallucinations(
        `${item.claim} ${item.source || ''} ${item.timeframe || ''}`,
        snapshot,
        allowedDollarNumbers
      );
      if (issues.length === 0) {
        safeCatalysts.push({
          claim: item.claim.trim(),
          source: typeof item.source === 'string' && item.source.trim() ? item.source.trim() : 'Snapshot telemetry',
          timeframe: typeof item.timeframe === 'string' && item.timeframe.trim() ? item.timeframe.trim() : 'Current scan',
        });
      } else {
        strippedClaims.push(...issues.map((i) => `[catalyst] ${i}`));
      }
    }
  }
  if (safeCatalysts.length === 0) {
    safeCatalysts.push(...fallback.verifiedCatalysts);
  }

  const safeRisks: RiskFactor[] = [];
  if (Array.isArray(raw.riskFactors)) {
    for (const item of raw.riskFactors) {
      if (!item || typeof item.risk !== 'string') continue;
      const issues = inspectTextForHallucinations(item.risk, snapshot, allowedDollarNumbers);
      if (issues.length === 0) {
        const sev = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(item.severity).toUpperCase())
          ? (String(item.severity).toUpperCase() as RiskFactor['severity'])
          : 'MEDIUM';
        safeRisks.push({ risk: item.risk.trim(), severity: sev });
      } else {
        strippedClaims.push(...issues.map((i) => `[risk] ${i}`));
      }
    }
  }
  if (safeRisks.length === 0) {
    safeRisks.push(...fallback.riskFactors);
  }

  // Inspect any LLM-provided telegram text for audit logging, then always emit the deterministic clean 6-line record
  const rawTelegram = typeof raw.telegramSummary === 'string' ? raw.telegramSummary.trim() : '';
  if (rawTelegram) {
    const telegramIssues = inspectTextForHallucinations(rawTelegram, snapshot, allowedDollarNumbers);
    if (telegramIssues.length > 0) {
      strippedClaims.push(...telegramIssues.map((i) => `[telegram] ${i}`));
    }
  }

  const rawQual =
    typeof raw.qualScore === 'number' && Number.isFinite(raw.qualScore)
      ? clamp(Math.round(raw.qualScore), 0, 100)
      : fallback.qualScore;

  const finalQualScore =
    strippedClaims.length > 0 ? clamp(Math.min(rawQual, fallback.qualScore), 0, 100) : rawQual;

  const validationPassed = strippedClaims.length === 0;

  return {
    narrative: {
      narrativeThesis: safeThesis,
      verifiedCatalysts: safeCatalysts,
      riskFactors: safeRisks,
      qualScore: finalQualScore,
      telegramSummary: fallback.telegramSummary,
      bitgetExecutionUrl: fallback.bitgetExecutionUrl,
      clientOid: fallback.clientOid,
      modelUsed: validationPassed ? modelUsed : `${modelUsed} (guardrail-sanitized)`,
      generatedAt: new Date().toISOString(),
      validationPassed,
      strippedClaims,
    },
    validationPassed,
    strippedClaims,
  };
}

export function applyCompositeRanking(
  snapshots: GermSnapshot[],
  config: ScanConfig = DEFAULT_SCAN_CONFIG
): GermSnapshot[] {
  const totalW = config.quantWeight + config.qualWeight;
  const qw = totalW > 0 ? config.quantWeight / totalW : 0.75;
  const qlw = totalW > 0 ? config.qualWeight / totalW : 0.25;

  // P0-2 (audit): the live ranking path must apply the same completeness cap as scoring.
  // Previously this recomputed compositeScore from raw scores and silently removed the cap.
  const updated = snapshots.map((s) => ({
    ...s,
    compositeScore: applyCompositeCompletenessCap({
      status: s.status,
      compositeScore: clamp(qw * s.quantScore + qlw * s.qualScore, 0, 100),
      volatilityVerified: s.quantBreakdown.volatility.verified,
      regressionVerified: s.quantBreakdown.regression.verified,
      goPlusVerified: s.securityAuditStatus === 'VERIFIED',
    }).compositeScore,
  }));

  const statusOrder: Record<GermSnapshot['status'], number> = {
    QUALIFIED: 0,
    WATCH: 1,
    CONFLICTED: 2,
    DISQUALIFIED: 3,
  };

  updated.sort((a, b) => {
    const statusDiff = statusOrder[a.status] - statusOrder[b.status];
    if (statusDiff !== 0) return statusDiff;
    if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
    if (b.liquidityUsd !== a.liquidityUsd) return b.liquidityUsd - a.liquidityUsd;
    return a.tokenId.localeCompare(b.tokenId);
  });

  let nextRank = 1;
  return updated.map((s) => {
    if (s.status === 'QUALIFIED') {
      return { ...s, rank: nextRank++ };
    }
    return { ...s, rank: null };
  });
}

export function buildAlertDedupKey(runId: string, tokenId: string, tier: AlertTier): string {
  return `${runId}_${tokenId}_${tier}`;
}
