import { Type, type TSchema } from "typebox";

import type { AgentToolCtx, AgentToolSpec } from "../agent/types.js";
import type { CheckType, ScenarioResult } from "./index.js";
import { loadScenario, readSessionEntries, runScenario } from "./index.js";

export function buildAutoresearchRunScenarioToolSpec(): AgentToolSpec {
  return {
    id: "autoresearch_run_scenario",
    tag: "autoresearch_run_scenario",
    title: "Autoresearch — Run Scenario",
    description:
      "Run a stored scenario against the latest autoresearch session entry and return the structured result. " +
      "Each scenario defines a set of checks (metric thresholds, output patterns, status expectations) that are " +
      "evaluated against the most recent session entry to determine whether an experiment passed or failed.",
    promptSnippet:
      "autoresearch_run_scenario({ scenario_id, session_id?, output_text? }) → ScenarioResult",
    whenToUse: [
      "After a carrier completes an autoresearch agenda item and an entry has been appended to the session",
      "To gate a keep/discard decision on a stored scenario",
      "During a self-improvement loop iteration to evaluate the latest experiment",
    ],
    whenNotToUse: [
      "When no autoresearch session entries exist yet for the given session_id",
      "To evaluate an entry other than the latest one — this tool always picks the last entry in the session",
    ],
    usageGuidelines: [
      "Pass `session_id` explicitly when the default session is not in use",
      "Pass `output_text` when any of the scenario's checks have type `output_schema` or `regex`",
      "Inspect `checkResults[*].reason` on failure to diagnose which check failed and why",
    ],
    guardrails: [
      "MUST NOT re-load the scenario after evaluation to fabricate a different result",
    ],
    parameters: Type.Object({
      scenario_id: Type.String(),
      session_id: Type.Optional(Type.String()),
      output_text: Type.Optional(Type.String()),
    }) as TSchema,
    async execute(args: unknown, _ctx: AgentToolCtx): Promise<ScenarioResult> {
      if (typeof args !== "object" || args === null) {
        return {
          scenarioId: "unknown",
          passed: false,
          checkResults: [
            { check: { type: "status" as CheckType }, passed: false, reason: "invalid args shape" },
          ],
          timestamp: new Date().toISOString(),
        };
      }

      const { scenario_id, session_id, output_text } = args as {
        scenario_id: string;
        session_id?: string;
        output_text?: string;
      };

      const scenario = await loadScenario(scenario_id);
      const sessionId = session_id ?? "default";
      const entries = await readSessionEntries(sessionId);

      if (entries.length === 0) {
        return {
          scenarioId: scenario.id,
          passed: false,
          checkResults: [
            { check: { type: "status" as CheckType }, passed: false, reason: "no session entries found" },
          ],
          timestamp: new Date().toISOString(),
        };
      }

      const latestEntry = entries[entries.length - 1];
      return runScenario(scenario, latestEntry, output_text);
    },
  };
}
