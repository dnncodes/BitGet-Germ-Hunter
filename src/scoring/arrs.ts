// scoring/arrs.ts

export type ArrsInputs = {
  vlv: number; // Volume-to-Liquidity Velocity
  liquidityUsd: number; // Primary pool liquidity (USD)
  narrativeStrength: number; // 0–100 (AI-grounded)
  smnf24h: number; // Smart Money Net Flow (24h), normalized -100 to 100
  unlockPressure90d: number; // % of supply unlocked in next 90d (0–100)
};

/**
 * Asymmetric Risk/Reward Score (0–100)
 * Weights:
 * - 30% Liquidity Depth (VLV band + pool size)
 * - 25% Narrative Strength
 * - 25% Whale Accumulation (SMNF)
 * - 20% Unlock Pressure (inverse)
 */
export function computeARRS(inputs: ArrsInputs): number {
  const { vlv, liquidityUsd, narrativeStrength, smnf24h, unlockPressure90d } =
    inputs;

  // 1) Liquidity Depth (0–100)
  // VLV band scoring: optimal 3–12 → 100; <1 or >20 → 0
  let vlvScore = 0;
  if (vlv >= 3 && vlv <= 12) {
    vlvScore = 100;
  } else if (vlv < 3) {
    vlvScore = Math.max(0, (vlv / 3) * 100);
  } else if (vlv > 12 && vlv <= 20) {
    vlvScore = Math.max(0, 100 - ((vlv - 12) / 8) * 100);
  } else {
    vlvScore = 0;
  }

  // Liquidity size bonus: >$1M → +10% bonus, <$250k → penalty
  let liqBonus = 0;
  if (liquidityUsd >= 1_000_000) liqBonus = 10;
  else if (liquidityUsd < 250_000) liqBonus = -20;

  const liquidityScore = Math.min(100, Math.max(0, vlvScore + liqBonus));

  // 2) Narrative Strength (0–100, direct)
  const narrativeScore = Math.min(100, Math.max(0, narrativeStrength));

  // 3) Whale Accumulation (SMNF normalized -100 to 100 → 0–100)
  const whaleScore = Math.min(100, Math.max(0, (smnf24h + 100) / 2));

  // 4) Unlock Pressure (inverse: 0% → 100, 100% → 0)
  const unlockScore = Math.max(0, 100 - unlockPressure90d);

  // Weighted composite
  const score =
    0.3 * liquidityScore +
    0.25 * narrativeScore +
    0.25 * whaleScore +
    0.2 * unlockScore;

  return Math.min(100, Math.max(0, Math.round(score)));
}

/**
 * Interpret ARRS score
 */
export function arrsRating(score: number): 'low' | 'medium' | 'high' {
  if (score >= 70) return 'high';
  if (score >= 50) return 'medium';
  return 'low';
}
