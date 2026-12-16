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
  const sec = records.find((r) => r.stage === SECURITY_STAGE);
  if (!sec) return { ok: false, reason: 'security screening not completed' };
  const idx = records.findIndex((r) => r.stage === 'DISCOVERY_SCORE_GENERATED');
  if (idx >= 0 && records.findIndex((r) => r.stage === SECURITY_STAGE) > idx) {
    return { ok: false, reason: 'score generated before security screening' };
  }
  if (!sec.evidenceSource) return { ok: false, reason: 'security stage has no evidence source' };
  return { ok: true, reason: 'ok' };
}
