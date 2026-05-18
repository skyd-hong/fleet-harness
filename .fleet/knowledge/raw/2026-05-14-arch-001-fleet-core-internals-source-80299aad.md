---
id: "arch-001-fleet-core-internals-source"
created: "2026-05-14T10:22:32.268Z"
sourceType: "inline"
title: "fleet-harness v0.19.0 전체 코드베이스 심층 정찰 보고서"
tags: ["architecture", "fleet-core", "fleet-harness", "internal", "reference", "current"]
contentHash: "80299aad"
---
fleet-harness v0.19.0 codebase deep reconnaissance — verified via multi-wave Vanguard sorties + direct file reads (packages/CLAUDE.md, packages/fleet-core/AGENTS.md, packages/fleet-wiki/AGENTS.md, packages/fleet-wiki/CLAUDE.md, pnpm-workspace.yaml structure).

KEY VERIFIED FACTS:

[WORKSPACE]
- pnpm monorepo, packageManager=pnpm@10.33.2, root name=fleet-harness version=0.19.0
- Workspace packages: engines/packages/* + packages/fleet-core + packages/fleet-harness + packages/fleet-wiki + packages/fleet-wiki-web
- Build: pnpm -r build (tsup); postinstall auto-builds; fleet-dev.js sets FLEET_HARNESS_DEV=1
- bin/fleet-main.mjs: loads @sbluemin/fleet-coding-agent main() with fleetExtension; package subcommands (install/remove/uninstall/update/list/config) pass argv as-is; others prepend --no-extensions

[FOUR INVARIANTS — packages/CLAUDE.md]
1. DOMAIN BOUNDARY: fleet-core must not import @sbluemin/fleet-* (except fleet-unified-agent) or @anthropic-ai/*. Sole fleet-ai gateway = fleet-harness/src/provider.ts. fleet-wiki: only typebox allowed. VERIFIED: zero violations in 133 fleet-core source files.
2. TWO EXECUTION PATTERNS: streaming (admiral.session.* + admiral.events module channel, long-lived ACP sessions, host Map<sessionId,push> routing) vs callback executor (admiral.executor.executeWithPool/executeOneShot, single turn returns ExecResult, carrier_dispatch/squadron/taskforce use this). Must never merge: streaming = global module channel multi-consumer; executor = owner-scoped finite callbacks.
3. SSoT: session-runtime.ts owns JSONL persistence; carrier-job-events.ts:TrackStatus owns 6-value enum; admiral/_shared/mcp.ts owns MCP server URL+token routing; fleet-unified-agent CLI_BACKENDS owns provider catalog; admiral/agent/tools.ts:EXECUTOR_MCP_TOOL_IDS owns executor whitelist (currently ["carrier_jobs"]).
4. PUBLIC SURFACE: only @sbluemin/fleet-core root barrel. No subpath exports. Internal admiral/agent/internal/ never re-exported.

[FLEET-CORE DIRECTORY — 133 .ts files]
src/index.ts (root barrel) | src/constants.ts | src/runtime-flags.ts
src/public/ — createFleetCoreRuntime(), admiral/admiralty/metaphor/infra-services.ts
src/admiral/ — Fleet orchestration:
  _shared/: mcp.ts (lazy singleton HTTP server), carrier-job-events.ts (TrackStatus)
  agent/: tools.ts (EXECUTOR_MCP_TOOL_IDS), session.ts (streaming), events.ts (module emit), executor.ts (callback), lifecycle.ts, connections.ts, models.ts
  agent/internal/: session-runtime.ts (JSONL persistence), session-engine.ts, mcp-router.ts, executor-engine.ts, post-connect.ts, tool-snapshot.ts
  carrier/ — single-carrier dispatch + 8 personas (genesis/sentinel/vanguard/nimitz/kirov/ohio/tempest/chronicle)
  carrier-jobs/, squadron/, taskforce/, request-directive/ — orchestration patterns
  protocols/ — doctrine + standing-orders (carrier-operations-policy, deep-dive, result-integrity)
  store/ — fleet-store.ts (models, cliTypeOverrides, offline/squadron state, _generation token)
src/admiralty/ — Grand Fleet read-only (ipc, reporter, statusSource, textSanitize, toolSpecs)
src/metaphor/ — naval worldview, operationName, directiveRefinement
src/infra/ — auth, dataDir, job (JSONL archive + UTF-8 truncation), log, settings

[4 FACADES exported from root barrel]
admiral: agent(streaming+callback), carrier(8 personas), squadron, taskforce, carrierJobs, requestDirective, protocols, store, prompts, constants
admiralty: ipc, reporter, statusSource, textSanitize, toolSpecs, runtimeAccess
metaphor: worldview, operationName, directiveRefinement, prompts
infra: auth, dataDir, job, log, settings

[SESSION PERSISTENCE — admiral/agent/internal/session-runtime.ts]
Two JSONL custom entry types:
  HOST_SESSION_CUSTOM_TYPE = "fleet/host-session"  → maps cli type → ACP sessionId (HostSessionStore)
  CARRIER_SESSION_CUSTOM_TYPE = "fleet/carrier-session" → maps poolKey → ACP sessionId (CarrierSessionStore)
Entry data: { action: "set"|"clear", key: string, sessionId?: string }
Restoration: replaySessionMappings() filters JSONL by type=="custom" + customType match, replays set/clear in log order.
_generation token (fleet-store.ts): monotonic counter; CAS loop captures generation, applies mutator, compares disk gen → retry up to 5x on mismatch; skips write if JSON.stringify delta empty.

[MCP ROUTING — admiral/_shared/mcp.ts + mcp-router.ts]
- startMcpServer(): lazy singleton, binds 127.0.0.1:0 (loopback, OS-assigned port, opaque /uuid path)
- Timeouts: 30 min (bodyTimeout/keepAlive/headers) — never drops LLM streams
- Per-session Bearer token isolation: toolCallArrivedCallbacks Map + pendingToolCalls Map keyed by token
- FIFO invariant: resolveNextToolCall must match pendingToolCalls[token][0].toolCallId (strict head-match); result pre-queued if arrives before MCP call
- EXECUTOR_MCP_TOOL_IDS = ["carrier_jobs"] — sub-agent carriers can only call carrier_jobs; carrier_dispatch/squadron/taskforce are host-only

[TOOL WIRING]
carrier_dispatch spec: fleet-core/admiral/carrier/tool-spec.ts
carrier_squadron spec: fleet-core/admiral/squadron/tool-spec.ts
carrier_taskforce spec: fleet-core/admiral/taskforce/tool-spec.ts
carrier_jobs spec: fleet-core/admiral/carrier-jobs/tool-spec.ts
fleet-harness/src/tools.ts:registerFleetPiTools() binds all via admiral.tools.list() → Pi registerTool()

[FLEET-HARNESS BOOT — packages/fleet-harness/src/boot.ts]
fleetPiExtension(pi) → bootFleet(ctx: ExtensionAPI):
  registerBoot() → registerProviderRuntime() → registerFleetLifecycle() → registerFleetWiki()
  → registerMetaphor() → registerJob() → registerSettings() → registerToolRegistry() → registerSystemSettingsCommand()
provider.ts 4 regions: #fleet-ai gateway | #streamAcp adapter | #thinking-level patch | #provider-runtime
grand-fleet/ activated by PI_GRAND_FLEET_ROLE env ("admiralty"|"fleet"); absent = skipped

[ENGINES]
@sbluemin/fleet-unified-agent (v0.74.0, separate versioning): CLI_BACKENDS SSoT in CliConfigs.ts
7 providers: claude (npx ACP, effort via _meta.claudeCode.options.effort), claude-zai (Z.AI env), claude-kimi (Kimi env), codex (ACP npx OR AppServer toggled by CODEX_USE_ACP), gemini (ACP direct, firstPromptPending), opencode-go (ACP direct), cursor (ACP direct)
ACP RPC: session/new, session/prompt, session/set_config_option, session/set_mode, session/load, session/close
TrackStatus enum: "conn"|"thinking"|"done"|"error"|"cancelled"|"pending"
ExecResult: { responseText, thoughtText, toolCalls[], status, error?, sessionId? }

[FLEET-WIKI — leaf package, only typebox dep]
9 MCP tools (names frozen): wiki_briefing, wiki_drydock, wiki_ingest, wiki_patch_queue, wiki_orient, wiki_read, wiki_resolve, wiki_compile_source, wiki_query
Storage: .fleet/knowledge/wiki/ (entries) + raw/ + archive/ + schema/ + conflicts/ + queue/_sets/ + index.json + log.md
Canonical link syntax: [[wiki:id]]
Claim sidecars: wiki/.claims/{id}.json — { entryId, claims: [{ id, text, sourceRefs, confidence }] }
