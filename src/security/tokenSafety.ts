/**
 * Token safety engine. Three outcomes, never a generic "safe":
 *   VERIFIED_SECURITY_CHECK      every required check ran and passed
 *   WARNING_PARTIAL_VERIFICATION some required checks did not run, or a non-critical warning exists
 *   CRITICAL_RISK_FAILED_CHECK   a critical check failed
 *
 * A check that did not run is UNVERIFIED. Absence of findings is NOT a pass.
 * A CRITICAL outcome overrides any discovery score (see applySecurityOverride).
 */

export type CheckOutcome = 'PASS' | 'WARNING' | 'CRITICAL' | 'UNVERIFIED';

export interface SafetyCheck {
  id: string;
  /** Required checks must run and pass for VERIFIED_SECURITY_CHECK. */
  required: boolean;
  outcome: CheckOutcome;
  /** Where the evidence came from, and when. Mandatory for every non-UNVERIFIED outcome. */
  evidence?: { source: string; retrievedAt: string };
  note?: string;
}

export type SafetyVerdict =
  | 'VERIFIED_SECURITY_CHECK'
  | 'WARNING_PARTIAL_VERIFICATION'
  | 'CRITICAL_RISK_FAILED_CHECK';

export interface SafetyAssessment {
  verdict: SafetyVerdict;
  criticalChecks: string[];
  warnings: string[];
  unverifiedRequired: string[];
}

export function assessTokenSafety(checks: SafetyCheck[]): SafetyAssessment {
  const criticalChecks = checks.filter((c) => c.outcome === 'CRITICAL').map((c) => c.id);
  const warnings = checks.filter((c) => c.outcome === 'WARNING').map((c) => c.id);
  const unverifiedRequired = checks
    .filter((c) => c.required && c.outcome === 'UNVERIFIED')
    .map((c) => c.id);

  // A required check that reports PASS without evidence is downgraded: unsourced passes do not count.
  const unsourcedPasses = checks
    .filter((c) => c.outcome === 'PASS' && !c.evidence)
    .map((c) => c.id);
  const unsourcedRequired = checks
    .filter((c) => c.required && unsourcedPasses.includes(c.id))
    .map((c) => c.id);

  let verdict: SafetyVerdict;
  if (criticalChecks.length > 0) {
    verdict = 'CRITICAL_RISK_FAILED_CHECK';
  } else if (
    unverifiedRequired.length > 0 ||
    unsourcedRequired.length > 0 ||
    warnings.length > 0
  ) {
    verdict = 'WARNING_PARTIAL_VERIFICATION';
  } else {
    verdict = 'VERIFIED_SECURITY_CHECK';
  }
  return {
    verdict,
    criticalChecks,
    warnings,
    unverifiedRequired: [...unverifiedRequired, ...unsourcedRequired],
  };
}

/**
 * Discovery score after the security override. CRITICAL → null (the asset cannot appear
 * in a shortlist), WARNING_PARTIAL → score is capped and labelled, VERIFIED → unchanged.
 */
export function applySecurityOverride(
  discoveryScore: number,
  assessment: SafetyAssessment,
  partialCap = 60
): { displayScore: number | null; shortlistEligible: boolean; reason: string } {
  if (assessment.verdict === 'CRITICAL_RISK_FAILED_CHECK') {
    return {
      displayScore: null,
      shortlistEligible: false,
      reason: `Critical check failed: ${assessment.criticalChecks.join(', ')}`,
    };
  }
  if (assessment.verdict === 'WARNING_PARTIAL_VERIFICATION') {
    return {
      displayScore: Math.min(discoveryScore, partialCap),
      shortlistEligible: false,
      reason: 'Security verification incomplete; score capped',
    };
  }
  return { displayScore: discoveryScore, shortlistEligible: true, reason: 'All required checks verified' };
}
