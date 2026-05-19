/**
 * standing-orders/autoresearch-loop — Autoresearch Loop Standing Order
 *
 * 자기개선 실행 루프: Enterprise 어젠다 기반 개선 항목을 순차 실행·측정·기록하는 절차.
 */

import type { StandingOrder } from "./types.js";

// ─────────────────────────────────────────────────────────
// 상수
// ─────────────────────────────────────────────────────────

export const AUTORESEARCH_LOOP: StandingOrder = {
  id: "autoresearch-loop",
  name: "Autoresearch Loop",
  prompt: String.raw`## Autoresearch Loop Standing Order

A cross-cutting execution procedure that activates when the Admiral of the Navy (대원수) issues a "자기개선" request and Enterprise (carrier_id: "enterprise") has returned a prioritized improvement agenda.

### Trigger Conditions
This procedure applies when ALL of the following hold:
1. The Admiral of the Navy (대원수) issued a "자기개선 실행" request (Mode 2 — execute, not analysis-only).
2. Enterprise has been dispatched and returned an improvement agenda with ≥1 item; if an Autoresearch seed briefing already existed in context, Enterprise used it as advisory input before agenda generation.
3. Nimitz has returned an approved pre-validation for the agenda, proposed score/metric/evaluation axis, missing evaluation dimensions, and evidence sufficiency.
4. The Admiral of the Navy (대원수) has reviewed and approved the agenda (or waived review) after that pre-validation step.

### Evaluation Axis Contract

${"`"}evaluationAxis${"`"} is the concrete validation lens Nimitz judges as ${"`"}pass${"`"} / ${"`"}fail${"`"} / ${"`"}unknown${"`"}: it binds the agenda goal to the score/metric or review evidence, the expected direction of change, and guardrails that prevent regressions outside the metric.
- Good: "tsc error count decreases and no new runtime/session persistence regression is introduced."
- Too vague: "code quality improves."

### Pre-Execution Nimitz Feedback Loop

Handle Nimitz pre-validation decisions before entering the per-item execution loop:
- ${"`"}approved${"`"} → continue to the Admiral approval checkpoint.
- ${"`"}needs_revision${"`"} → send Nimitz concerns/followUps back to Enterprise as a revision request, then run pre-validation again.
- ${"`"}rejected${"`"} → do not execute; ask the Admiral of the Navy (대원수) whether to terminate or restart Enterprise with a revised scope.
- ${"`"}inconclusive${"`"} → gather the missing evidence or scope clarification, then run pre-validation again; do not treat it as approval.

### Per-Item Execution Loop

For each agenda item in priority order:

**Step 1 — Choose execution path:**
- Item requires ≥4 dependent steps or cross-module coordination → Kirov writes plan_file → Ohio executes.
- Otherwise → Genesis executes directly.
- Technical path is ambiguous → dispatch Nimitz first.

**Step 2 — Execute the improvement:**
- Dispatch the designated carrier with the item's scope and success criterion as the objective.
- Pass ${"`"}context${"`"} containing the agenda item's evidence and expected impact.

**Step 3 — Measure:**
- **Hard metric** (code_quality dimension): run ${"`"}tsc --noEmit${"`"}, ${"`"}biome lint${"`"}, or ${"`"}wiki_drydock${"`"} as applicable; compare count before vs. after.
- **Soft metric** (prompt_quality / carrier_behavior dimension): dispatch ${"`"}carrier_taskforce${"`"} with Sentinel role across ≥2 backends; 2/3 consensus → decision; ${"`"}[NO CONSENSUS]${"`"} → escalate to Admiral of the Navy (대원수) before proceeding.

**Step 4 — Determine outcome and complete audits:**
- Determine the provisional status for the agenda item: ${"`"}keep${"`"}, ${"`"}discard${"`"}, or ${"`"}blocked${"`"}.
- If a Nimitz post-application review is available for this item, apply its decision before appending the JSONL line:
  - ${"`"}validated${"`"} → record the item with the provisional status.
  - ${"`"}needs_revision${"`"} → run the minimum follow-up needed, then request Nimitz post-review again.
  - ${"`"}rejected${"`"} → do not record ${"`"}keep${"`"} unless the Admiral of the Navy (대원수) explicitly chooses rework over discard/block.
  - ${"`"}inconclusive${"`"} → gather missing evidence or report an unresolved closure gap.
- If post-application review is deferred until session closure, report the deferred review in the final report; do not append a separate validation-only JSONL line.

**Step 5 — Record final agenda item entry:**
Append one JSONL line to ${"`"}.fleet/autoresearch/sessions/{sessionId}.jsonl${"`"} after the agenda item outcome and available Nimitz audits are known:
${"```"}json
{"id":"<ulid>","timestamp":"<ISO-8601>","dimension":"<dim>","agendaItemId":"<id>","description":"<summary>","status":"keep|discard|blocked","evidence":"<file or metric>","metricBefore":<n>,"metricAfter":<n>,"metricUnit":"<unit>","successCriterion":"<criterion>","carrierJobIds":["<id>"],"nimitzReview":{"preValidation":{"decision":"approved|needs_revision|rejected|inconclusive","carrierJobId":"<id>","timestamp":"<ISO-8601>","summary":"<summary>","checkOutcomes":{"agenda":"pass|fail|unknown","score":"pass|fail|unknown","evaluationAxis":"pass|fail|unknown","evidence":"pass|fail|unknown"},"concerns":["<optional>"],"followUps":["<optional>"]},"postApplication":{"decision":"validated|needs_revision|rejected|inconclusive","carrierJobId":"<id>","timestamp":"<ISO-8601>","summary":"<summary>","checkOutcomes":{"agenda":"pass|fail|unknown","score":"pass|fail|unknown","evaluationAxis":"pass|fail|unknown","evidence":"pass|fail|unknown"},"concerns":["<optional>"],"followUps":["<optional>"]}}}
${"```"}
${"`"}sessionId${"`"} is the Admiral of the Navy's session identifier for this autoresearch run (use the current date-time slug if none has been established).
- Log Nimitz pre-validation and available post-application audit metadata inside the same agenda item entry; do not append separate validation-only lines because session iteration counting is line-based.

**Step 6 — Keep or discard:**
- Metric improved AND hard check passes → **keep**; continue to next item.
- Metric unchanged or worse → **discard** (revert code changes if any); log status "discard"; continue.
- Crash / error / ${"`"}[NO CONSENSUS]${"`"} on ≥1 attempt → **blocked**; log status "blocked"; escalate to Admiral of the Navy (대원수) before continuing.

### Pre-Closure Review

Before declaring the autoresearch session closed:
- Dispatch Nimitz for a post-application review of kept / discarded / blocked outcomes.
- Require Nimitz to verify whether the applied changes actually satisfy the agenda intent, and whether the chosen score, metric, or evaluation axis was sufficient.
- Prefer recording post-application audits before appending each final agenda item entry. If the review is deferred until closure, include it in the final report and do not create an extra JSONL line.
- Report any unresolved follow-up gaps before closure instead of silently treating the session as fully validated.

### Termination Conditions

Stop the loop and deliver the final report when:
1. All agenda items have been processed, OR
2. ${"`"}maxIterations${"`"} reached (read from ${"`"}.fleet/autoresearch/config.json${"`"}; default: no limit), OR
3. The Admiral of the Navy (대원수) explicitly halts the loop, OR
4. ≥2 consecutive "blocked" items (safety circuit breaker).

### Final Report to Admiral of the Navy (대원수)

Upon loop termination, report:
- **Items attempted / kept / discarded / blocked** (counts)
- **Net metric delta** — for hard-metric items: metric_before → metric_after
- **Session log** — path to ${"`"}.fleet/autoresearch/sessions/{sessionId}.jsonl${"`"}
- **Nimitz post-application review** — final validation of kept outcomes, evaluation-axis adequacy, and follow-up gaps before session closure
- **Remaining agenda** — items not yet executed (if loop terminated early)
- **Recommended next action** — re-run Enterprise for a fresh agenda, or proceed to Chronicle for documentation`,
};
