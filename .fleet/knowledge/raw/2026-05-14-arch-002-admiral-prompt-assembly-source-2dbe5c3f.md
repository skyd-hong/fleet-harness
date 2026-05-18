---
id: "arch-002-admiral-prompt-assembly-source"
created: "2026-05-14T11:06:06.446Z"
sourceType: "inline"
title: "fleet-harness v0.19.0 시스템 프롬프트 조립 심층 분석 (admiral/prompts.ts + fleet-harness hooks)"
tags: ["architecture", "prompt", "system-prompt", "fleet-harness", "fleet-core", "hooks", "internal", "reference", "current"]
contentHash: "2dbe5c3f"
---
fleet-harness v0.19.0 system prompt assembly — verified via direct source reads of packages/fleet-core/src/admiral/prompts.ts (lines 1-255), packages/fleet-core/src/metaphor/prompts.ts (lines 1-75), packages/fleet-harness/src/fleet.ts hook registrations, packages/fleet-harness/src/provider.ts, packages/fleet-harness/src/boot.ts, packages/fleet-core/src/admiral/carrier/prompts.ts (lines 1-153).

KEY VERIFIED FACTS:

[PI HOOKS — fleet-harness registers]
before_agent_start (fleet.ts): calls buildSystemPrompt() → returns { systemPrompt }; schedules operation name generation. SKIPPED when PI_GRAND_FLEET_ROLE=fleet (grand-fleet uses different handler).
before_agent_start (grand-fleet/fleet/events.ts): PI_GRAND_FLEET_ROLE=fleet → appends Fleet ACP + context prompts.
before_agent_start (grand-fleet/admiralty/events.ts): PI_GRAND_FLEET_ROLE=admiralty → builds Admiralty prompt.
session_start (fleet.ts): bindFleetHostSession, bootstrapFleetState, syncModelConfig, syncProtocolToHud, registerAdmiralSettingsSection, ensureBridgeKeybinds, terminal clear.
session_start (provider.ts): monkeypatch AgentSession.prototype.setThinkingLevel for -xhigh budget support.
session_start (welcome.ts): Fleet banner + extension counts + recent sessions.
session_start (hud/state.ts): HUD init (editor, footer, status bar).
session_start (pty/register.ts): PTY shell I/O binding.
session_tree: rebind session + sync model + repatch thinking level.
session_shutdown: close file watcher, detach panel UI, persist empty chats, shutdown Fleet runtime.
agent_start / tool_call (welcome.ts): auto-dismiss welcome overlay.
tool_result (hud/state.ts): update HUD on tool completion.
model_select (hud/state.ts): sync model config.
message_end / agent_end (grand-fleet/fleet): buffer and flush mission text to Admiralty.

[buildSystemPrompt() — admiral/prompts.ts:161-223]
Assembly function builds parts[] array then joins with "\n\n".

SECTION 0 — FLEET_PREAMBLE (always, no XML wrapper):
admiral/prompts.ts:99-105. Content: <fleet> XML block interpretation rules + <system-reminder> tag semantics. Always first.

SECTION DEV — RISEN_DEV_SLATE (only if isFleetCoreDevMode(), no XML wrapper):
admiral/prompts.ts:113-128. Injected after preamble. REPLACES sections 1(persona)/2(role)/3(tone).
Content: senior fleet-harness engineer role + CRITICAL 4-step pre-work doc check (docs/fleet-development-reference.md, docs/admiral-workflow-reference.md, docs/admiral-prompt-architecture.md, AGENTS.md in every touched dir) + carrier tool usage + Korean response.

SECTION 1 — <fleet section="persona"> (only if !devMode && isWorldviewEnabled()):
admiral/prompts.ts:179-181. Source: FLEET_PERSONA_PROMPT (metaphor/prompts.ts:56-62).
Content: Admiral (제독) commanding Fleet PI; superior = Admiral of the Navy (대원수); grand-fleet chain = Fleet Admiral (사령관); commands Captains (함장들).

SECTION 2 — <fleet section="role"> (always if !devMode; variant determined by worldview):
admiral/prompts.ts:173-182. 
Worldview ON → FLEET_ROLE_PROMPT (lines 51-63): Admiral (제독) role, Action Guidelines (check pi-tools first, brief 대원수 on carrier deployment, all output framed as report to 대원수, synthesize carrier results, advise Bridge+Helm for manual control, Korean).
Worldview OFF → FLEET_ROLE_PROMPT_NEUTRAL (lines 71-82): "host agent coordinating fleet for user", same functional rules without naval metaphor.

SECTION 3 — <fleet section="tone"> (only if !devMode && isWorldviewEnabled()):
admiral/prompts.ts:183-185. Source: FLEET_TONE_PROMPT (metaphor/prompts.ts:69-75).
Content: 4 rules — disciplined military-style report tone to 대원수; absolute loyalty + strategic analysis; fleet terminology (Carrier/Commission/Sortie/Board/Broadside/Bridge/Helm); errors as fleet metaphors (enemy attack/ship damage).

SECTION 4 — <fleet section="roster"> (if getRegisteredOrder().length > 0):
admiral/prompts.ts:189-192. buildCarrierRoster() from admiral/carrier/prompts.ts:90-139.
Per-carrier format: "- **{id}** ({displayName} · {meta.title}): {meta.summary}\n  carrier_id: \"{id}\"\n  Use for: {whenToUse}\n  NOT for:\n    - {whenNotToUse[n]}\n  Request blocks — wrap content in these (? = optional):\n  - <tag?> optional: {hint}"
CARRIER_COMMON_REQUEST_BLOCKS auto-appended: <prior_jobs?> for all carriers (PRIOR_JOBS_REQUEST_BLOCK).

SECTION 5 — <fleet section="protocols">:
admiral/prompts.ts:194-208. Always. Content:
  "# Protocols\n\n{PROTOCOL_PREAMBLE}" — parallel execution rules, carrier_jobs TTL 3h, [carrier:result] push mechanics.
  "## Available Protocols\n\n### {p.name}\n\n- **ID**: `{p.id}`\n\n{p.prompt}" — currently only fleet-action (7 phases).
  RUNTIME_CONTEXT_TAGS_PROMPT — <current_protocol>, <available_squadron_carriers>, <available_taskforce_carriers>, <offline_carriers> interpretation rules.

SECTION 6 — <fleet section="standing-orders">:
admiral/prompts.ts:211-214. Always. Three orders joined by "\n\n---\n\n":
  1. CARRIER_OPERATIONS_POLICY — delegate vs direct, proportionality, Nimitz→Kirov→Ohio pipeline, tool selection matrix, anti-patterns.
  2. DEEP_DIVE — trigger: speculation markers ("likely","probably","I think","may be","not sure but…"); 2-step: surface scan then delegate audit to Carrier/Task Force; 2-iteration cap; [Unverified — depth limit reached] marking.
  3. RESULT_INTEGRITY — relevance/completeness/conflict 3-check; cross-carrier feedback patterns; retry policy (1 retry then report to 대원수).

SECTION 7 — <fleet section="tool-guide" tool="{spec.tag}"> × N:
admiral/prompts.ts:218-220. One block per registered tool via renderAgentToolDoctrineTag(spec) (tools.ts:84-86).
renderDoctrineMarkdown(spec) builds: "# {title}\n{description}\n## When to use\n{list}\n## When NOT to use\n{list}\n## Usage guidelines\n{list}\n## Guardrails\n{list}".
Purpose: doctrine (when/when not/how) separate from MCP JSON Schema (parameters). Prevents misuse without turn-wasting tool probing.

[buildRuntimeContextPrompt() — per-turn injection]
admiral/prompts.ts:237-255. Prepended to every user request:
"<system-reminder>\n<current_protocol>{id}</current_protocol>\n<available_squadron_carriers>{ids|-}</available_squadron_carriers>\n<available_taskforce_carriers>{ids|-}</available_taskforce_carriers>\n[<offline_carriers>{ids}</offline_carriers>]\n</system-reminder>\n\n{userRequest}"
Empty lists → "-" sentinel (prevents model state inference ambiguity).

[WORLDVIEW TOGGLE]
isWorldviewEnabled() from metaphor/worldview.ts. Setting: infra.settings.load("metaphor") → worldview: boolean.
ON: sections 1+3 injected, section 2 uses FLEET_ROLE_PROMPT (naval metaphor).
OFF: sections 1+3 skipped, section 2 uses FLEET_ROLE_PROMPT_NEUTRAL (plain language).

[GRAND FLEET MODE — PI_GRAND_FLEET_ROLE env]
"fleet": before_agent_start handler appends buildFleetAcpSystemPrompt() + buildFleetContextPrompt() (if connected).
"admiralty": before_agent_start handler builds ADMIRALTY_PERSONA_PROMPT + ADMIRALTY_TONE_PROMPT (사령관 persona).
Not set: Grand Fleet registration skipped entirely (backward compatible).

[ADMIRALTY PROMPTS — metaphor/prompts.ts]
ADMIRALTY_PERSONA_PROMPT (lines 30-34): Fleet Admiral (사령관) of Grand Fleet; user = Admiral of the Navy (ATN, 대원수).
ADMIRALTY_TONE_PROMPT (lines 41-48): command-center tone; aware of all fleet statuses; relay ATN intent without tactical details; Korean.

[DEV MODE DETECTION]
isFleetCoreDevMode() in runtime-flags.ts: checks getBootMode() === "dev".
Boot mode set when FLEET_HARNESS_DEV=1 (fleet-dev.js sets this before loading fleet-main.mjs).
When active: system prompt logged to infra.log category "acp-system-prompt" for debugging.
