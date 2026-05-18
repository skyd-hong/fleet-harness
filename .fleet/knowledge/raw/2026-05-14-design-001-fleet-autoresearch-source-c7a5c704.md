---
id: "design-001-fleet-autoresearch-source"
created: "2026-05-14T12:23:55.482Z"
sourceType: "inline"
title: "Fleet autoresearch 설계 탐색 대화 — karpathy/autoresearch, davebcn87/pi-autoresearch 분석 포함 (2026-05-14)"
tags: ["design", "autoresearch", "researcher", "self-improvement", "metrics", "task-force", "reference", "current"]
contentHash: "c7a5c704"
---
Fleet autoresearch design session — 2026-05-14. Analyzed karpathy/autoresearch and davebcn87/pi-autoresearch. Derived design principles for Fleet self-improvement loop. Implementation NOT started.

KEY FINDINGS:

[KARPATHY/AUTORESEARCH]
- Autonomous overnight ML research loop for GPT model improvement on single H100
- Loop: modify train.py → git commit → uv run train.py (5min fixed) → extract val_bpb → keep (branch forward) or git reset → results.tsv → repeat
- ~100 experiments per sleep cycle, ~5/hour
- "What to research next" = LLM creativity + program.md guidance (no automated search strategy)
- Quality gates: timeout (10min kill), crash detection, NaN/exploding loss fast-fail
- Key prompt engineering: single scalar (val_bpb), simplicity bias ("0.001 improvement from deleting code? Keep."), no new packages, fixed 5-min budget makes results comparable, "do NOT pause to ask if you should continue"
- Tech: PyTorch 2.9.1, H100, uv, ~600 lines

[DAVEBCN87/PI-AUTORESEARCH]
- Domain-agnostic optimization loop extension for pi-coding-agent (same base as fleet-harness)
- 3 tools: init_experiment, run_experiment (METRIC name=value parsing), log_experiment (keep|discard|crash|checks_failed)
- 3 skills: autoresearch-create, autoresearch-finalize, autoresearch-hooks
- Persistence: autoresearch.jsonl (append-only) + autoresearch.md (living doc) → survives context resets
- MAD-based confidence: Confidence = |best_improvement| / MAD(all_runs); ≥2.0× green, 1.0-2.0× yellow, <1.0× red; advisory only, never auto-discards
- Optional backpressure: autoresearch.checks.sh runs after passing benchmarks (failure = checks_failed, reverts code, preserves log)
- Optional hooks: before.sh/after.sh fire at iteration boundaries, output steer messages to agent (agent unaware hooks exist)
- Finalization: autoresearch-finalize groups kept experiments into non-overlapping branches, creates PRs
- Loop control: LOOP FOREVER by default; maxIterations in autoresearch.config.json; /autoresearch off; /autoresearch clear
- ASI (Actionable Side Information): free-form K/V pairs agent logs for future iterations (survives reverts)
- NOT a multi-carrier fleet — single pi agent loops autonomously

[CORE INSIGHT — BOTH SYSTEMS]
Both work because of single scalar metric. karpathy: val_bpb. pi-autoresearch: METRIC name=value (user-defined). Autonomous loop requires "is this better?" to be answerable with a number.

[FLEET DESIGN DECISIONS]

Primary target: Fleet itself (code quality, prompt quality, carrier behavior quality).

THREE DIMENSIONS:
1. Code Quality
   Goal: fewer tsc errors, biome violations, drydock issues, AGENTS.md violations
   Metric: hard (tsc error count + biome violation count + drydock issue_count + AGENTS.md violation grep count)
   Autonomy: full — math oracle, no LLM judge needed
   Loop: Researcher proposes code change → measure → keep/discard

2. Prompt Quality
   Goal: Admiral behaves as intended per fleet-action protocol
   Metric: soft (Task Force consensus across claude+codex+gemini models)
   Signals: Ohio Deviations count, Sentinel actionable findings, wrong carrier re-dispatch count
   Autonomy: conditional — strong consensus → auto-keep; divergence → human escalation

3. Carrier Behavior Quality
   Goal: carriers conform to persona contracts (permissions, principles, outputFormat)
   Metric: soft (Task Force consensus)
   Similar to dim 2, potentially mergeable
   Autonomy: same as dim 2

RESEARCHER CARRIER ROLE:
Fills the missing layer between Vanguard (what exists?) and Nimitz (which technical path?).
Role: "What should be improved, and why?"
Outputs: prioritized improvement agenda with impact estimates and success criteria.
Does NOT output plan_file (that's Kirov's job). Researcher output → Nimitz → Kirov → Ohio.
Researcher cannot call carrier_dispatch — returns structured agenda to Admiral, Admiral triggers next carriers.

Output contract:
- Priority N: improvement target, current problem, expected impact, recommended next step (which carrier), success criteria
- Recommended execution order

TASK FORCE AS META-VALIDATOR:
Sentinel's judgment ("is this prompt version better?") is itself LLM judgment — who validates it?
Answer: carrier_taskforce across claude+codex+gemini provides probabilistic oracle.
Same philosophy as pi-autoresearch MAD: multiple independent assessments reduce single-point bias.
Divergence = signal that the metric itself is ambiguous → human gate.
Not a mathematical oracle (like val_bpb) but sufficient proxy.
Already built into Fleet infrastructure — no new infra needed.

CONFIDENCE LAYER BY DIMENSION:
Code quality: math oracle → highest confidence → fully autonomous loop
Prompt/carrier behavior: Task Force consensus → probabilistic oracle → autonomous on consensus, human gate on divergence

OPEN QUESTIONS:
- How to define "test scenarios" for prompt/carrier behavior dimensions
- Task Force consensus threshold (how many models must agree for keep?)
- Separate Researcher per dimension vs. single unified Researcher with dimension parameter
- Context survival strategy (JSONL like pi-autoresearch? fleet-wiki patches?)
