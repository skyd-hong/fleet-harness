---
id: "arch-006-autoresearch-scenario-runner-source"
created: "2026-05-18T11:08:10.892Z"
sourceType: "inline"
title: "feat/researcher_carrier — autoresearch_run_scenario MCP 툴 구현 (2026-05-18, commit 34d5197)"
tags: ["architecture", "autoresearch", "scenario", "mcp-tool", "fleet-core", "internal", "reference", "current"]
contentHash: "c87208a7"
---
feat/researcher_carrier branch commit 34d5197 — autoresearch scenario runner. Verified via direct file reads.

[SCENARIO TYPES — autoresearch/scenario.ts]
CheckType = "metric_improved" | "metric_threshold" | "output_schema" | "regex" | "status"

ScenarioCheck { type: CheckType; [key: string]: unknown }  (open-ended extra fields per type)

ScenarioDefinition {
  id: string;
  dimension: AutoresearchDimension;
  description: string;
  checks: ScenarioCheck[];
}

CheckResult {
  check: ScenarioCheck;
  passed: boolean;
  reason?: string;
}

ScenarioResult {
  scenarioId: string;
  passed: boolean;   // true only if ALL checks pass
  checkResults: CheckResult[];
  timestamp: string; // ISO-8601
}

[SCENARIO STORAGE FUNCTIONS — autoresearch/scenario.ts]
loadScenario(scenarioId: string): Promise<ScenarioDefinition>
  - reads .fleet/autoresearch/scenarios/{id}.json
  - throws Error("Scenario not found") on ENOENT
  - other I/O errors re-thrown

saveScenario(scenario: ScenarioDefinition): Promise<void>
  - calls ensureAutoresearchDirs() first
  - writes to .fleet/autoresearch/scenarios/{id}.json with JSON.stringify(indent 2)+"\n"

[SCENARIO RUNNER — autoresearch/scenario.ts]
runScenario(scenario, entry, outputText?): ScenarioResult — pure synchronous evaluation
  - maps each check through evaluateCheck(check, entry, outputText)
  - passed = checkResults.every(r => r.passed)

Per-check evaluation logic:
  metric_improved:
    FAIL if entry.metricBefore or entry.metricAfter is undefined
    FAIL if metricAfter >= metricBefore (lower is better)
    PASS otherwise
  
  metric_threshold:
    FAIL if check.threshold is not a number
    FAIL if entry.metricAfter is undefined
    FAIL if metricAfter > threshold
    PASS otherwise
  
  output_schema:
    FAIL if check.required_sections is not string[]
    FAIL if outputText is undefined
    FAIL if any required_section not found in outputText (substring check)
    PASS if all sections present
  
  regex:
    FAIL if check.pattern is not string
    FAIL if pattern is invalid regex (try/catch on new RegExp())
    FAIL if outputText is undefined
    FAIL if regex.test(outputText) is false
    PASS otherwise
  
  status:
    FAIL if check.expected is not a valid AutoresearchEntryStatus
    FAIL if entry.status !== expected
    PASS otherwise
  
  unknown type: FAIL with reason "unknown check type: {type}"

[MCP TOOL SPEC — autoresearch/tool-spec.ts]
Function: buildAutoresearchRunScenarioToolSpec(): AgentToolSpec

id: "autoresearch_run_scenario"
tag: "autoresearch_run_scenario"
title: "Autoresearch — Run Scenario"

TypeBox parameters schema:
  scenario_id: Type.String() — required; ID of scenario in .fleet/autoresearch/scenarios/
  session_id: Type.Optional(Type.String()) — session log to read; defaults to "default"
  output_text: Type.Optional(Type.String()) — carrier output text for output_schema/regex checks

execute(args, ctx):
  1. Parse args (scenario_id, session_id ?? "default", output_text)
  2. Call loadScenario(scenario_id)
  3. Call readSessionEntries(session_id)
  4. If entries.length === 0: return ScenarioResult with passed=false, synthetic checkResult { check: { type: "status" as CheckType }, passed: false, reason: "no session entries found" }
  5. Get latestEntry = entries[entries.length - 1]
  6. Call runScenario(scenario, latestEntry, output_text)
  7. Return ScenarioResult

[TOOL REGISTRATION — admiral/agent/tools.ts]
import { buildAutoresearchRunScenarioToolSpec } from "../autoresearch/tool-spec.js";
In buildDefaultToolSpecs(): specs.push(buildAutoresearchRunScenarioToolSpec()) after buildCarrierJobsToolSpec()
Auto-registered via ensureDefaultToolsRegistered() lazy init — no explicit call needed at runtime.
Exposed to Admiral via getAllAgentTools() → fleet-harness registerFleetPiTools() → Pi registerTool()

[NOT IN THIS IMPLEMENTATION — phase 2]
- tool_invoked check type (requires access to Pi session tool call log, not just session JSONL)
- llm_judge check type (requires carrier_taskforce dispatch from execute())
- ScenarioResult persistence (writing results back to .fleet/autoresearch/)
- scenario discovery/listing endpoint
- Adding autoresearch_run_scenario to EXECUTOR_MCP_TOOL_IDS (sub-agent access)

[SCENARIO FILE FORMAT — example]
.fleet/autoresearch/scenarios/code-quality-tsc-baseline.json:
{
  "id": "code-quality-tsc-baseline",
  "dimension": "code_quality",
  "description": "TypeScript error count improved from baseline",
  "checks": [
    { "type": "metric_improved" },
    { "type": "metric_threshold", "threshold": 0 },
    { "type": "status", "expected": "keep" }
  ]
}
