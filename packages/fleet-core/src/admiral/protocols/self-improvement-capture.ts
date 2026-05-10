/**
 * protocols/self-improvement-capture — Self-Improvement Capture follow-up prompt
 */

// ─────────────────────────────────────────────────────────
// 타입
// ─────────────────────────────────────────────────────────

export interface SelfImprovementCaptureSession {
  branchId: string;
}

export interface SelfImprovementCaptureDirectiveOptions {
  session?: SelfImprovementCaptureSession;
}

// ─────────────────────────────────────────────────────────
// 상수
// ─────────────────────────────────────────────────────────

export const SELF_IMPROVEMENT_CAPTURE_DIRECTIVE = String.raw`Run Self-Improvement Capture for the active task in this session.

Produce a verification packet only. Do not implement, merge, release, activate, mutate runtime state, alter tools, widen executor MCP access, or write Fleet Wiki queued/raw files.

Required packet:
1. Hypothesis — the proposed Fleet improvement and expected behavior change.
2. Baseline — the current behavior, prompt, workflow, or evidence that motivates the improvement.
3. Metrics / Evidence — the observation, test, review result, or user-visible outcome that would prove the improvement helped.
4. Fleet Wiki staging — a proposed Fleet Wiki staging entry or exact queue recommendation. If a Fleet Wiki entry is proposed, include the structured tag \`self-improvement\` in its tags/metadata. Staging is not approval.
5. Human approval gate — the explicit approval needed before implementation, merge, release, or activation.`;

// ─────────────────────────────────────────────────────────
// 함수
// ─────────────────────────────────────────────────────────

export function buildSelfImprovementCaptureDirective(
  options: SelfImprovementCaptureDirectiveOptions = {},
): string {
  if (!options.session) return SELF_IMPROVEMENT_CAPTURE_DIRECTIVE;

  return `${SELF_IMPROVEMENT_CAPTURE_DIRECTIVE}

Session context:
- Base the capture on the current conversation/session history.
- Current branch: \`${options.session.branchId}\``;
}
