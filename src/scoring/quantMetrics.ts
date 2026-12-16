/**
 * Strict ARRS (Asymmetric Risk/Reward Score) — single source of truth.
 *
 * Replaces the defaulting `computeQuantMetrics` previously in src/types/schemas.ts.
 * Rule: an input that is not supplied is NEVER replaced with a constant. If any
 * scored input is missing, the result is DATA_INCOMPLETE and no score is produced.
 *
 * Weights (unchanged from the v3.2 documentation): 30% liquidity depth,
 * 25% narrative, 25% smart-money flow, 20% unlock protection.
 */

export type TeamLockType = 'multi-sig' | 'vesting' | 'eoa' | null;

export interface ArrsInputs {
  marketCapUsd: number | null;
  fdvUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  /** Percent of supply unlocking in the next 90 days (0–100). */
  unlockPct90d: number | null;
  /** Top-10 holder share excluding LP/bridge/burn addresses (0–100). */
  top10HolderPct: number | null;
  /** Qualitative narrative score 0–100 (deterministic or validated). */
  narrativeScore: number | null;
  /** Net smart-money flow over 24h in USD. Null when no attributed source exists. */
  smartMoneyNetFlow24hUsd: number | null;
  teamLockType: TeamLockType;
  buyTaxPct: number | null;
  sellTaxPct: number | null;
  isHoneypot: boolean | null;
}

export type RuleStatus = 'PASS' | 'FAIL' | 'UNVERIFIED';

export interface ArrsRules {
  marketCap: RuleStatus; // $2M – $200M
  liquidityFloor: RuleStatus; // >= $250k
  teamVesting: RuleStatus; // multi-sig or vesting
  unlockPressure: RuleStatus; // <= 10% in 90d
  antiHoneypot: RuleStatus; // not honeypot, buy/sell tax <= 5%
}

export interface ArrsBreakdown {
  liquidityDepthScore: number;
  narrativeStrengthScore: number;
  whaleAccumulationScore: number;
  unlockPressureScore: number;
}

export type ArrsResult =
  | {
      status: 'COMPLETE';
      arrsScore: number;
      breakdown: ArrsBreakdown;
      vlv: number;
      dilutionIndex: number | null;
      smartMoneyNetFlow24hUsd: number;
      top10HolderPct: number | null;
      rules: ArrsRules;
    }
  | {
      status: 'DATA_INCOMPLETE';
      missingInputs: (keyof ArrsInputs)[];
      vlv: number | null;
      dilutionIndex: number | null;
      rules: ArrsRules;
    };

const SCORED_INPUTS: (keyof ArrsInputs)[] = [
  'liquidityUsd',
  'volume24hUsd',
  'narrativeScore',
  'smartMoneyNetFlow24hUsd',
  'unlockPct90d',
];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Liquidity depth: VLV band 3–12 → 100, linear ramps to 0 at VLV 0 and VLV 20; plus size bonus. */
function liquidityDepthScore(vlv: number, liquidityUsd: number): number {
  let vlvScore: number;
  if (vlv >= 3 && vlv <= 12) vlvScore = 100;
  else if (vlv < 3) vlvScore = clamp((vlv / 3) * 100, 0, 100);
  else if (vlv <= 20) vlvScore = clamp(100 - ((vlv - 12) / 8) * 100, 0, 100);
  else vlvScore = 0;
  let bonus = 0;
  if (liquidityUsd >= 1_000_000) bonus = 10;
  else if (liquidityUsd < 250_000) bonus = -20;
  return clamp(vlvScore + bonus, 0, 100);
}

/** Smart-money score from net flow, bucketed as documented in the v3.2 specification. */
function whaleScore(flowUsd: number): number {
  if (flowUsd > 500_000) return 95;
  if (flowUsd > 100_000) return 80;
  if (flowUsd > 0) return 65;
  return 20;
}

/** Unlock protection: bands for ≤2%, ≤5%, ≤10%; beyond that 100 − 5·u, floored at 0. */
function unlockScore(unlockPct: number): number {
  if (unlockPct <= 2) return 95;
  if (unlockPct <= 5) return 85;
  if (unlockPct <= 10) return 70;
  return clamp(100 - unlockPct * 5, 0, 100);
}

function evaluateRules(i: ArrsInputs): ArrsRules {
  const tri = (ok: boolean | null): RuleStatus => (ok === null ? 'UNVERIFIED' : ok ? 'PASS' : 'FAIL');
  const mc = i.marketCapUsd;
  const liq = i.liquidityUsd;
  const teamOk = i.teamLockType === null ? null : i.teamLockType === 'multi-sig' || i.teamLockType === 'vesting';
  const unlockOk = i.unlockPct90d === null ? null : i.unlockPct90d <= 10;
  let honeypotOk: boolean | null = null;
  if (i.isHoneypot !== null && i.buyTaxPct !== null && i.sellTaxPct !== null) {
    honeypotOk = !i.isHoneypot && i.buyTaxPct <= 5 && i.sellTaxPct <= 5;
  }
  return {
    marketCap: tri(mc === null ? null : mc >= 2_000_000 && mc <= 200_000_000),
    liquidityFloor: tri(liq === null ? null : liq >= 250_000),
    teamVesting: tri(teamOk),
    unlockPressure: tri(unlockOk),
    antiHoneypot: tri(honeypotOk),
  };
}

export function computeArrs(inputs: ArrsInputs): ArrsResult {
  const rules = evaluateRules(inputs);
  const missing = SCORED_INPUTS.filter((k) => !isNum(inputs[k]));

  const vlv =
    isNum(inputs.volume24hUsd) && isNum(inputs.liquidityUsd) && inputs.liquidityUsd > 0
      ? inputs.volume24hUsd / inputs.liquidityUsd
      : null;
  const dilutionIndex =
    isNum(inputs.fdvUsd) && isNum(inputs.marketCapUsd) && inputs.marketCapUsd > 0
      ? inputs.fdvUsd / inputs.marketCapUsd
      : null;

  if (missing.length > 0 || vlv === null) {
    if (vlv === null && !missing.includes('liquidityUsd') && !missing.includes('volume24hUsd')) {
      missing.push('liquidityUsd');
    }
    return { status: 'DATA_INCOMPLETE', missingInputs: missing, vlv, dilutionIndex, rules };
  }

  const breakdown: ArrsBreakdown = {
    liquidityDepthScore: liquidityDepthScore(vlv, inputs.liquidityUsd as number),
    narrativeStrengthScore: clamp(inputs.narrativeScore as number, 0, 100),
    whaleAccumulationScore: whaleScore(inputs.smartMoneyNetFlow24hUsd as number),
    unlockPressureScore: unlockScore(inputs.unlockPct90d as number),
  };
  const score =
    0.3 * breakdown.liquidityDepthScore +
    0.25 * breakdown.narrativeStrengthScore +
    0.25 * breakdown.whaleAccumulationScore +
    0.2 * breakdown.unlockPressureScore;

  return {
    status: 'COMPLETE',
    arrsScore: clamp(Math.round(score), 0, 100),
    breakdown,
    vlv: Math.round(vlv * 100) / 100,
    dilutionIndex: dilutionIndex === null ? null : Math.round(dilutionIndex * 100) / 100,
    smartMoneyNetFlow24hUsd: inputs.smartMoneyNetFlow24hUsd as number,
    top10HolderPct: inputs.top10HolderPct,
    rules,
  };
}
