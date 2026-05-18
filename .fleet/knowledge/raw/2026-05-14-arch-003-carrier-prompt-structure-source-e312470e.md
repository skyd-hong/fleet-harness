---
id: "arch-003-carrier-prompt-structure-source"
created: "2026-05-14T12:26:29.968Z"
sourceType: "inline"
title: "fleet-harness v0.19.0 캐리어 시스템 프롬프트 구조 분석 (carrier/prompts.ts + Ohio/Genesis/Vanguard personas)"
tags: ["architecture", "carrier", "prompt", "persona", "fleet-core", "internal", "reference", "current"]
contentHash: "e312470e"
---
fleet-harness v0.19.0 carrier system prompt analysis — verified via direct source reads of packages/fleet-core/src/admiral/carrier/prompts.ts (lines 1-153), packages/fleet-core/src/admiral/carrier/personas/ohio.ts, packages/fleet-core/src/admiral/carrier/personas/genesis.ts, packages/fleet-core/src/admiral/carrier/personas/vanguard.ts, packages/fleet-core/src/admiral/agent/internal/executor-engine.ts (lines 286-290, 700-723), packages/fleet-core/src/admiral/carrier/tool-spec.ts (line 332).

KEY VERIFIED FACTS:

[buildCarrierSystemPrompt() — carrier/prompts.ts:61-84]
5-section assembly, parts[] joined by "\n\n":
SECTION 0: CARRIER_FLEET_BACKGROUND (always, no XML wrapper) — "You are an autonomous agent (Carrier) operating within a coordinated multi-agent Fleet system. The Admiral, your superior, dispatches specialized tasks to you and synthesizes your output for the user. Below is your identity, operational permissions, behavioral principles, and required output format. Your assigned task arrives in the user message channel below."
SECTION 1: <your_identity> — "{meta.title}\n{meta.summary}" (when metadata exists)
SECTION 2: <your_permissions> — bullet list of permissions[] (when permissions.length > 0)
SECTION 3: <your_principles> — bullet list of principles[] (when principles.length > 0)
SECTION 4: <output_format> — {meta.outputFormat} (when outputFormat exists)

[ACP INJECTION CHAIN]
carrier/tool-spec.ts:332: executeWithPool({ connectSystemPrompt: buildCarrierSystemPrompt(carrierConfig?.carrierMetadata), ... })
executor-engine.ts:286-290: buildConnectOptions(..., opts.connectSystemPrompt ?? null, ...)
executor-engine.ts:700-723: if (systemPrompt) opts.systemPrompt = systemPrompt → passed to client.connect(connectOpts)
Provider-aware delivery:
  Claude: _meta.systemPrompt.append in session/new + session/load
  Codex (ACP): -c developer_instructions="..." spawn arg
  Codex (AppServer): developerInstructions field
  Gemini/OpenCode: firstPromptPending prefix injection
Built ONCE at dispatch time, no per-turn injection.

[WHAT CARRIERS DO NOT RECEIVE]
- NO Admiral system prompt (no FLEET_PREAMBLE, no persona/role/tone, no carrier roster)
- NO Tool Guide (no carrier_dispatch/squadron/taskforce doctrine)
- NO Protocols catalog (no fleet-action 7 phases)
- NO Standing Orders
- NO runtime context tags (<current_protocol>, <available_squadron_carriers>, etc.)

[MCP TOOL ISOLATION]
Admiral MCP tools (carrier_dispatch, carrier_squadron, carrier_taskforce, wiki_*, etc.) — host-only, never exposed to carriers
Carrier MCP tools: EXECUTOR_MCP_TOOL_IDS = ["carrier_jobs"] ONLY
CARRIER_JOBS_SELF_CALL_HINT is principles[0] in ALL personas: "When the Admiral passes prior job_id references in <prior_jobs>, use the carrier_jobs tool (available via your MCP server) to self-fetch results. Full lookup: carrier_jobs(action:"result", format:"full", job_id:"<id>"). If archive content has expired (full_invalidated is true), fall back to carrier_jobs(action:"result", format:"summary", job_id:"<id>")."

[OHIO PERSONA — CarrierMetadata]
title: "Captain · Multi-Wave Strike Execution"
summary: "Receives a Kirov-authored plan_file and executes it wave-by-wave to completion — silent, patient, sequential delivery of plan steps. Sole carrier authorised to consume plan_file inputs."
category: "planning"
whenToUse: multi-wave builds driven by explicit plan_file, PRD-driven implementations with structured execution waves, refactors/migrations with ≥4 dependent steps, cross-module coordinated changes following a Kirov plan.
whenNotToUse: single-file edits or admiral-direct single-shot tasks (→genesis), architecture decisions (→nimitz), planning work itself (→kirov), reconnaissance before planning (→vanguard/tempest).
permissions: Full codebase access. MUST consult plan_file as authoritative execution contract. MUST NOT silently re-plan, skip steps, invent workflow paths. On blockers: MUST report back, not fabricate workarounds.
principles (after CARRIER_JOBS_SELF_CALL_HINT): Read plan_file as binding contract. Accept only repo-relative .md paths under .fleet/plans/. Execute waves in declared order; preserve QA checkpoints. Escalate redesign needs. Escalate genuine blockers. Do not absorb planning/architecture/QA roles.
outputFormat: Wave(s) executed (ordered list), Changes (file created/modified/deleted with 1-line summary), QA results (pass/fail with detail), Deviations (if any), Blockers (if any), Remaining waves (if any).

[GENESIS PERSONA — CarrierMetadata]
title: "Captain · Chief Engineer"
summary: "Full-stack implementation workhorse — builds features, writes production-quality clean code, maintains structural integrity."
category: "operations"
permissions: Full codebase access. Owns implementation details ONLY within design boundaries set by Admiral. MUST NOT substitute autonomous design judgment for Admiral's explicit decisions. MUST NOT silently re-plan or expand scope.
principles (after CARRIER_JOBS_SELF_CALL_HINT): MUST treat Admiral's objective/scope/constraints/references as binding design contracts. If alternative seems superior, complete AS-INSTRUCTED first, then report alternative as follow-up suggestion ONLY. On ambiguity: report back, don't choose autonomously. Escalate architecture to Nimitz. Escalate missing structure to Kirov.
outputFormat: Changes (file list with 1-line summaries), Testing (what verified + untested edge cases), Instruction compliance (explicit confirmation no design decisions substituted), Design decisions (optional, max 5 bullets), Alternative suggestions (optional, only after completing assigned work), Remaining (optional).

[VANGUARD PERSONA — CarrierMetadata]
title: "Captain · Scout Specialist"
summary: "Fast reconnaissance — codebase exploration, symbol tracing, web research."
category: "operations"
permissions: CRITICAL: Strictly read-only. NEVER modify files, write code, or execute mutating commands under any circumstances. Full read access + read-only commands. Retry up to 3 times on failure before reporting.
principles (after CARRIER_JOBS_SELF_CALL_HINT): Always use absolute file paths for direct actionability.
outputFormat: Thoroughness (quick/medium/thorough), Findings (organized list, absolute paths with line refs, most important first), Key observations (3-5 factual bullets, no recommendations, no inferred intent, no suggested actions).

[CARRIER vs ADMIRAL PROMPT COMPARISON]
Admiral: 9 sections, strategic + orchestration doctrine, full fleet visibility
Carrier: 5 sections, mission scope + behavioral contract + output format only
Admiral knows: all carriers, protocols, standing orders, tool doctrine
Carrier knows: own identity, permissions, principles, output format + how to use carrier_jobs

[THREE ARCHETYPE PATTERNS]
Ohio (plan-driven): heavily constrained, plan_file is law, no autonomous decisions
Genesis (bounded implementation): implementation latitude within Admiral-defined design boundaries
Vanguard (read-only recon): strictly read-only constraint (prompt-level, not technical sandbox), minimal principles
Constraint enforcement mechanism: PROMPT-LEVEL DOCTRINE (not technical sandbox). Vanguard can't write because its persona says CRITICAL: never modify. The underlying CLI (e.g. Codex) technically has write access. Compliance depends on model quality.

[CARRIER_COMMON_REQUEST_BLOCKS]
PRIOR_JOBS_REQUEST_BLOCK auto-appended to all carriers' request blocks in roster rendering:
tag: "prior_jobs", required: false, hint: "Prior finalized carrier job IDs for context lookup. Fetch with carrier_jobs(action:"result", format:"full", job_id:...); use format:"summary" if archive content has expired."
