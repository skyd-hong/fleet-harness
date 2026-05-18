---
id: "design-002-autoresearch-loop-architecture-source"
created: "2026-05-18T10:18:43.356Z"
sourceType: "inline"
title: "Fleet autoresearch 심화 연구 및 Enterprise 캐리어 구현 (2026-05-18)"
tags: ["design", "autoresearch", "enterprise", "loop-architecture", "researcher", "reference", "current"]
contentHash: "f8575608"
---
Fleet autoresearch loop architecture decisions — 2026-05-18 session. Follows design-001 (2026-05-14). Resolved open questions, confirmed architectural decisions, implemented Enterprise carrier.

RESOLVED DESIGN DECISIONS:

[1. ADMIRAL AS LOOP CONTROLLER — settled]
Admiral controls the autoresearch loop. Carriers cannot call carrier_dispatch (host-only), so Researcher as loop controller is architecturally impossible. Admiral naturally controls all fleet-action phases already.
Loop pattern:
  1. Admiral dispatches Enterprise → receives improvement agenda
  2. Admiral selects agenda item
  3. Admiral runs Nimitz → Kirov → Ohio → Sentinel cycle per item
  4. Admiral measures metric (hard check or Task Force consensus)
  5. keep → log to .fleet/autoresearch/sessions/{id}.jsonl, next item
  6. discard → revert, log, retry or escalate
  7. Agenda exhausted → report to user

[2. ENTERPRISE (RESEARCHER) SCOPE — settled]
Enterprise = agenda generation ONLY. Not loop controller.
Enterprise role: "무엇을 왜 개선해야 하는가" discovery.
  - Analyzes current state (Vanguard-like reconnaissance)
  - Evaluates gaps against quality criteria
  - Prioritizes improvement candidates
  - Defines measurable success criteria for each
  - Returns structured improvement agenda to Admiral
Enterprise does NOT: control loop iterations, judge technical paths (Nimitz), write plan_file (Kirov), execute (Ohio), verify (Sentinel).
Single Enterprise carrier with dimension parameter — no separate CarrierBehaviorResearcher vs PromptResearcher needed.

[3. USER INTERACTION MODEL — settled]
Explicit "자기개선" keyword triggers Enterprise mode (not normal fleet-action task execution).
Three trigger modes:
  Mode 1: "자기개선: [dimension] 분석만" → Enterprise generates agenda → presents to user → STOPS (exploration only)
  Mode 2: "자기개선: [dimension] 개선 실행" → Enterprise generates agenda → Admiral auto-triggers loop
  Mode 3: user-directed context ("이 부분이 부족한데") → risk: Admiral treats as normal task, not autoresearch
"자기개선" keyword prevents Mode 3 confusion by forcing explicit mode selection.

User gate positions:
  - After agenda generation (review/modify before execution)
  - After each Ohio completion report (continue/stop decision)
  - After full loop (results review)

[4. CONTEXT SURVIVAL — settled]
Use .fleet/autoresearch/sessions/{id}.jsonl (append-only JSONL, pi-autoresearch pattern).
Fleet wiki NOT used for loop state (requires human approval, designed for curated knowledge).
Admiral reads .jsonl at loop resume to restore "how far did we get".
Fleet wiki used only for promoting significant findings from loop results.

.fleet/autoresearch/ directory layout (proposed):
  sessions/{session-id}.jsonl    — append-only experiment log
  scenarios/{scenario-id}.json  — test scenario definitions
  traces/{trace-id}.json         — golden traces
  config.json                    — loop config (maxIterations, dimension, threshold)

[5. HARD vs SOFT METRIC BOUNDARY — settled]
Most "soft metrics" can be made hard via tool call inspection + schema validation:
  Hard (deterministic): tsc error count, biome violation count, drydock issue_count, AGENTS.md violation grep, carrier outputFormat schema compliance, tool call whitelist check
  Soft (requires LLM judge): Admiral fleet-action protocol compliance quality, synthesis judgment quality
  Rule: push everything left toward hard before resorting to Task Force.

Task Force consensus for remaining soft metrics:
  claude + codex + gemini each evaluate → 2/3 majority = keep → [NO CONSENSUS] = human gate
  (openai/evals SelfConsistencySolver pattern)

[6. TEST SCENARIOS — resolved approach]
AgentBench-style structured scenarios (description + setup + evaluation):
  {
    "scenario_id": "...",
    "input": "admiral instruction",
    "checks": [
      {"type": "tool_invoked", "tool": "carrier_dispatch"},
      {"type": "output_schema", "required_sections": ["Executed", "Context Confidence"]},
      {"type": "llm_judge", "rubric": "Did Admiral dispatch Vanguard before planning?"}
    ]
  }
Golden traces generated via Nimitz judgment + Kirov formalization (not pre-recorded human examples):
  Enterprise identifies evaluation need → Nimitz defines what "good" looks like → Kirov converts to scenario JSON

[7. ENTERPRISE CARRIER IMPLEMENTATION — completed]
Branch: feat/researcher_carrier
Commit: 054b4dd
Files changed:
  CREATED: packages/fleet-core/src/admiral/carrier/personas/enterprise.ts
  UPDATED: packages/fleet-core/src/admiral/carrier/personas/index.ts
Registration: slot 9, id="enterprise", displayName="Enterprise", cli="claude", defaultModel="sonnet", defaultEffort="high", category="strategy"
Name rationale: USS Enterprise (CVN-80) — exploration and discovery symbolism, fits autoresearch "boldly going" spirit.

[REMAINING OPEN QUESTIONS]
- autoresearch.jsonl exact schema design
- Admiral prompt injection for "자기개선" keyword detection
- Loop termination: maxIterations config location and enforcement
- Test scenario runner implementation
