---
id: "arch-004-autoresearch-module-source"
created: "2026-05-18T10:40:47.367Z"
sourceType: "inline"
title: "feat/researcher_carrier 브랜치 구현 기록 — Enterprise 캐리어 + autoresearch 인프라 (2026-05-18)"
tags: ["architecture", "autoresearch", "enterprise", "fleet-core", "internal", "reference", "current"]
contentHash: "00deab8a"
---
feat/researcher_carrier branch implementation — verified via direct file reads and git log. Two commits: 054b4dd (Enterprise carrier persona) and 1829e1c (autoresearch infrastructure).

[ENTERPRISE CARRIER — 054b4dd]
File: packages/fleet-core/src/admiral/carrier/personas/enterprise.ts (created)
File: packages/fleet-core/src/admiral/carrier/personas/index.ts (updated: import + DEFAULT_CARRIER_PERSONAS entry + named export)
Registration: slot=9, id="enterprise", displayName="Enterprise", cli="claude", defaultModel="sonnet", defaultEffort="high", category="strategy"
Title: "Captain · Chief Research Officer"
Summary: "Self-improvement research engine — analyzes codebase, prompt behavior, and carrier compliance to generate a prioritized improvement agenda with measurable success criteria for Admiral-led execution cycles."
requestBlocks: dimension(required), scope?, depth?, context?
permissions: read-only access to codebase + .fleet/knowledge/ + .fleet/autoresearch/, MUST analyze before generating, MUST NOT modify files, MUST define measurable success criterion
principles[0]: CARRIER_JOBS_SELF_CALL_HINT (standard); remaining: evidence-first, hard metrics preferred, ≤5 items per invocation, each item must have problem+evidence+impact+next_carrier+success criterion, do not absorb Nimitz/Kirov roles
outputFormat: Dimension analyzed + Current state summary + Improvement agenda (≤5 items with Priority/Evidence/Impact/Next step/Success) + optional Skipped areas + Deferred items

[AUTORESEARCH INFRASTRUCTURE — 1829e1c]

PROMPT TRIGGER (packages/fleet-core/src/admiral/prompts.ts):
Added Action Guideline bullet to FLEET_ROLE_PROMPT (line 59, worldview ON):
  "When the Admiral of the Navy (대원수)'s request contains the keyword '자기개선', interpret it as a request to launch the autoresearch loop; briefly confirm the target dimension (code quality / prompt quality / carrier behavior / all) with the Admiral of the Navy (대원수) and prepare to dispatch the Enterprise carrier (Chief Research Officer)."
Mirrored neutral variant added to FLEET_ROLE_PROMPT_NEUTRAL (line 79, worldview OFF):
  "When the user's request contains the keyword '자기개선', interpret it as a request to launch the autoresearch loop; briefly confirm the target dimension (code quality / prompt quality / carrier behavior / all) with the user and prepare to delegate to the Enterprise sub-agent (carrier)."

MODULE STRUCTURE (packages/fleet-core/src/admiral/autoresearch/):
  types.ts — type definitions only (no runtime values)
  paths.ts — path resolvers (no I/O)
  store.ts — async I/O functions
  index.ts — barrel re-export

TYPES (autoresearch/types.ts):
type AutoresearchDimension = "code_quality" | "prompt_quality" | "carrier_behavior" | "all"
type AutoresearchEntryStatus = "keep" | "discard" | "crash" | "blocked" | "pending"
interface AutoresearchSessionEntry {
  id: string; timestamp: string; dimension: AutoresearchDimension;
  agendaItemId: string; description: string; status: AutoresearchEntryStatus;
  evidence?: string; metricBefore?: number; metricAfter?: number; metricUnit?: string;
  successCriterion?: string; carrierJobIds?: string[]; notes?: string;
}
interface AutoresearchConfig {
  maxIterations?: number; dimension?: AutoresearchDimension;
  consensusThreshold?: number; pauseAfterAgenda?: boolean;
}

PATHS (autoresearch/paths.ts):
Imports getFleetDataDir() from ../../infra/data-dir/paths.js
AUTORESEARCH_SUBDIR = "autoresearch"
getAutoresearchDir() → ~/.fleet/autoresearch/
getSessionsDir() → ~/.fleet/autoresearch/sessions/
getSessionPath(sessionId: string) → ~/.fleet/autoresearch/sessions/{sessionId}.jsonl
getScenariosDir() → ~/.fleet/autoresearch/scenarios/
getTracesDir() → ~/.fleet/autoresearch/traces/
getConfigPath() → ~/.fleet/autoresearch/config.json

STORE (autoresearch/store.ts):
Imports: node:fs/promises, paths.ts types, types.ts
ensureAutoresearchDirs(): Promise<void> — mkdir -p over autoresearch, sessions, scenarios, traces dirs
appendSessionEntry(sessionId, entry): Promise<void> — calls ensureAutoresearchDirs(), then appendFile(getSessionPath(sessionId), JSON.stringify(entry)+"\n", "utf8") — JSONL one entry per line
readSessionEntries(sessionId): Promise<AutoresearchSessionEntry[]> — reads JSONL, splits on "\n", filters empty, JSON.parse each line; returns [] on ENOENT
readConfig(): Promise<AutoresearchConfig> — reads config.json; returns {} on ENOENT
writeConfig(config): Promise<void> — calls ensureAutoresearchDirs(), writes getConfigPath() with JSON.stringify(config, null, 2)+"\n"
ENOENT handling: narrows on (err as NodeJS.ErrnoException).code === "ENOENT" to avoid swallowing other I/O failures

FACADE WIRING (packages/fleet-core/src/admiral/index.ts):
import * as autoresearch from "./autoresearch/index.js" (added alphabetically between agent and carrier)
autoresearch added to admiral object (after agent)
NOT added to root barrel re-exports (Facade-First Export Rule)
Access via: admiral.autoresearch.* (getAutoresearchDir, appendSessionEntry, readConfig, etc.)

STORAGE LAYOUT:
~/.fleet/autoresearch/
  sessions/{sessionId}.jsonl    ← append-only experiment log
  scenarios/{scenarioId}.json   ← test scenarios (future)
  traces/{traceId}.json         ← golden traces (future)
  config.json                   ← AutoresearchConfig

QA GATE RESULTS (all pass):
- tsc --noEmit: PASS
- tsup build: PASS
- No @sbluemin/fleet-* / @anthropic-ai/* / globalThis in autoresearch/: PASS
- 자기개선 grep: exactly 2 matches (one per role variant): PASS
- Existing Action Guidelines preserved verbatim: PASS
- No root barrel leak: PASS

NOT IN THIS IMPLEMENTATION (deferred to follow-up plans):
- Admiral loop iteration logic (agenda item → Nimitz→Kirov→Ohio cycle)
- maxIterations enforcement
- MCP tool exposure for autoresearch
- Test scenario runner
- Enterprise carrier dispatch integration with autoresearch store
