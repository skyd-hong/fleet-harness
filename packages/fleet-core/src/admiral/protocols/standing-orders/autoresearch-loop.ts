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
2. Enterprise has been dispatched and returned an improvement agenda with ≥1 item.
3. The Admiral of the Navy (대원수) has reviewed and approved the agenda (or waived review).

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

**Step 4 — Record result:**
Append one JSONL line to ${"`"}.fleet/autoresearch/sessions/{sessionId}.jsonl${"`"}:
${"```"}json
{"id":"<ulid>","timestamp":"<ISO-8601>","dimension":"<dim>","agendaItemId":"<id>","description":"<summary>","status":"keep|discard|blocked","evidence":"<file or metric>","metricBefore":<n>,"metricAfter":<n>,"metricUnit":"<unit>","successCriterion":"<criterion>","carrierJobIds":["<id>"]}
${"```"}
${"`"}sessionId${"`"} is the Admiral of the Navy's session identifier for this autoresearch run (use the current date-time slug if none has been established).

**Step 5 — Keep or discard:**
- Metric improved AND hard check passes → **keep**; continue to next item.
- Metric unchanged or worse → **discard** (revert code changes if any); log status "discard"; continue.
- Crash / error / ${"`"}[NO CONSENSUS]${"`"} on ≥1 attempt → **blocked**; log status "blocked"; escalate to Admiral of the Navy (대원수) before continuing.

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
- **Remaining agenda** — items not yet executed (if loop terminated early)
- **Recommended next action** — re-run Enterprise for a fresh agenda, or proceed to Chronicle for documentation`,
};
