/**
 * Discovery lifecycle. Stages advance strictly in order; none may be skipped.
 * In particular the security stage (6) must be COMPLETED before tokenomics or any score.
 */

export const STAGES = [
  'NEW_CONTRACT_DETECTED',
  'CONTRACT_IDENTITY_VERIFIED',
  'TOKEN_METADATA_VERIFIED',
  'LIQUIDITY_POOL_IDENTIFIED',
  'TRADING_AVAILABILITY_CONFIRMED',
  'SECURITY_SCREENING_COMPLETED',
  'TOKENOMICS_ASSESSED',
  'ADOPTION_ANALYZED',
  'DISCOVERY_SCORE_GENERATED',
  'BEGINNER_ACCESSIBILITY_EVALUATED',
] as const;

export type Stage = (typeof STAGES)[number];

export const SECURITY_STAGE: Stage = 'SECURITY_SCREENING_COMPLETED';

export interface StageRecord {
  stage: Stage;
  completedAt: string; // ISO-8601 UTC
  evidenceSource: string;
}

/** Returns the next stage, or null if all are complete. Refuses to advance on invalid order. */
export function nextStage(records: StageRecord[]): Stage | null {
  if (records.length >= STAGES.length) return null;
  const expected = STAGES[records.length];
  // Records must be a strict prefix of STAGES, in order.
  for (let i = 0; i < records.length; i++) {
    if (records[i].stage !== STAGES[i]) {
      throw new Error(`stage order violated at ${i}: expected ${STAGES[i]}, got ${records[i].stage}`);
    }
  }
  return expected;
}

/** A score may only be generated after the security stage has completed with evidence. */
export function canGenerateScore(records: StageRecord[]): { ok: boolean; reason: string } {
  const secIdx = STAGES.indexOf(SECURITY_STAGE);
  // Every stage up to and including security must be recorded, in order, with evidence.
  for (let i = 0; i <= secIdx; i++) {
    const rec = records[i];
    if (!rec || rec.stage !== STAGES[i]) {
      return { ok: false, reason: `stage ${STAGES[i]} not completed in order` };
    }
    if (!rec.evidenceSource) return { ok: false, reason: `stage ${STAGES[i]} has no evidence source` };
  }
  if (records.some((r) => r.stage === 'DISCOVERY_SCORE_GENERATED')) {
    return { ok: false, reason: 'score already generated for this record set' };
  }
  return { ok: true, reason: 'ok' };
}
