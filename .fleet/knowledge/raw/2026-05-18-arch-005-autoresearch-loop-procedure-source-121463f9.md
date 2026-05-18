---
id: "arch-005-autoresearch-loop-procedure-source"
created: "2026-05-18T10:52:55.674Z"
sourceType: "inline"
title: "feat/researcher_carrier — Autoresearch Loop Standing Order + maxIterations 유틸리티 (2026-05-18)"
tags: ["architecture", "autoresearch", "standing-order", "loop", "fleet-core", "internal", "reference", "current"]
contentHash: "121463f9"
---
feat/researcher_carrier branch — commits d78a990 (Autoresearch Loop standing order) and 009c2e0 (maxIterations utilities).

[AUTORESEARCH LOOP STANDING ORDER — d78a990]
File: packages/fleet-core/src/admiral/protocols/standing-orders/autoresearch-loop.ts (created)
File: packages/fleet-core/src/admiral/protocols/standing-orders/index.ts (updated: import + STANDING_ORDERS array append + export *)
Registration: AUTORESEARCH_LOOP appended as 4th (last) element in STANDING_ORDERS array. Always injected into every system prompt.

StandingOrder shape:
  id: "autoresearch-loop"
  name: "Autoresearch Loop"

Standing Order trigger conditions (ALL must hold):
  1. "자기개선 실행" request (Mode 2 — execute, not analysis-only)
  2. Enterprise dispatched and returned agenda with ≥1 item
  3. Admiral of the Navy reviewed/approved the agenda

Per-item execution loop (5 steps):
  Step 1 — Choose execution path:
    ≥4 dependent steps or cross-module → Kirov writes plan_file → Ohio executes
    Otherwise → Genesis directly
    Technical path ambiguous → Nimitz first
  
  Step 2 — Execute the improvement:
    Dispatch designated carrier with item's scope and success criterion as objective
    Pass context containing agenda item's evidence and expected impact
  
  Step 3 — Measure:
    Hard metric (code_quality): run tsc --noEmit / biome lint / wiki_drydock; compare before vs. after count
    Soft metric (prompt_quality / carrier_behavior): dispatch carrier_taskforce with Sentinel role across ≥2 backends; 2/3 consensus → decision; [NO CONSENSUS] → escalate to Admiral of the Navy
  
  Step 4 — Record result:
    Append one JSONL line to .fleet/autoresearch/sessions/{sessionId}.jsonl
    Schema: {id, timestamp, dimension, agendaItemId, description, status, evidence, metricBefore, metricAfter, metricUnit, successCriterion, carrierJobIds}
    sessionId = current session's date-time slug if none established
  
  Step 5 — Keep or discard:
    Metric improved AND hard check passes → keep; continue to next item
    Metric unchanged or worse → discard (revert code changes); log "discard"; continue
    Crash / error / [NO CONSENSUS] on ≥1 attempt → blocked; log "blocked"; escalate before continuing

Termination conditions (any one triggers stop):
  1. All agenda items processed
  2. maxIterations reached (read from .fleet/autoresearch/config.json; default: no limit)
  3. Admiral of the Navy explicitly halts
  4. ≥2 consecutive "blocked" items (safety circuit breaker)

Final report to Admiral of the Navy:
  Items attempted / kept / discarded / blocked (counts)
  Net metric delta — metric_before → metric_after for hard-metric items
  Session log path — .fleet/autoresearch/sessions/{sessionId}.jsonl
  Remaining agenda — items not yet executed if terminated early
  Recommended next action — re-run Enterprise or proceed to Chronicle

[MAXITERATIONS UTILITIES — 009c2e0]
File: packages/fleet-core/src/admiral/autoresearch/store.ts (updated)
Added two functions:

countSessionEntries(sessionId: string): Promise<number>
  — calls readSessionEntries(sessionId) and returns entries.length
  — purpose: count iterations without loading full entry data

hasReachedMaxIterations(sessionId: string): Promise<boolean>
  — calls readConfig() for maxIterations
  — if maxIterations is undefined or 0, returns false (no limit)
  — otherwise calls countSessionEntries(sessionId); returns count >= maxIterations
  — purpose: single boolean gate at top of each loop iteration

[STANDING ORDER vs FLEET_ROLE_PROMPT DISTINCTION]
Standing Orders = "어떤 상황에서 어떤 절차를 따르는가" (cross-cutting meta-procedure, always active)
FLEET_ROLE_PROMPT = "당신은 누구이고 어떤 규칙으로 행동하는가" (identity + basic action guidelines)
"자기개선" keyword detection → FLEET_ROLE_PROMPT Action Guideline (specific keyword trigger)
Autoresearch loop execution procedure → Standing Order (cross-cutting procedure that applies when triggered)
These complement each other: FLEET_ROLE_PROMPT says "when you see this keyword, activate autoresearch mode"; Standing Order says "when in autoresearch mode, follow these steps"

[TEST SCENARIO RUNNER — not yet implemented]
Concept: loads .fleet/autoresearch/scenarios/{id}.json, runs Admiral/carrier through scenario, evaluates checks (tool_invoked, output_schema, llm_judge), reports pass/fail as hard metric.
Needed for: structured evaluation of soft metrics (prompt_quality, carrier_behavior dimensions).
Current alternative: carrier_taskforce with Sentinel role for ad-hoc soft metric evaluation.
Status: deferred to follow-up plan.
