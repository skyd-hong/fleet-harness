import * as fs from "node:fs/promises";
import * as path from "node:path";

import type { AutoresearchDimension, AutoresearchEntryStatus, AutoresearchSessionEntry } from "./types.js";
import { getScenariosDir } from "./paths.js";
import { ensureAutoresearchDirs } from "./store.js";

// ═════════════════════════════════════════════════════════
// Types / Interfaces
// ═════════════════════════════════════════════════════════

export type CheckType = "metric_improved" | "metric_threshold" | "output_schema" | "regex" | "status";

export interface ScenarioCheck {
  type: CheckType;
  [key: string]: unknown;
}

export interface ScenarioDefinition {
  id: string;
  dimension: AutoresearchDimension;
  description: string;
  checks: ScenarioCheck[];
}

export interface CheckResult {
  check: ScenarioCheck;
  passed: boolean;
  reason?: string;
}

export interface ScenarioResult {
  scenarioId: string;
  passed: boolean;
  checkResults: CheckResult[];
  timestamp: string;
}

// ═════════════════════════════════════════════════════════
// Functions
// ═════════════════════════════════════════════════════════

export async function loadScenario(scenarioId: string): Promise<ScenarioDefinition> {
  await ensureAutoresearchDirs();
  const filePath = path.join(getScenariosDir(), `${scenarioId}.json`);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as ScenarioDefinition;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Scenario "${scenarioId}" not found at ${filePath}`);
    }
    throw err;
  }
}

export async function saveScenario(scenario: ScenarioDefinition): Promise<void> {
  await ensureAutoresearchDirs();
  await fs.writeFile(
    path.join(getScenariosDir(), `${scenario.id}.json`),
    JSON.stringify(scenario, null, 2) + "\n",
    "utf8",
  );
}

export function runScenario(
  scenario: ScenarioDefinition,
  entry: AutoresearchSessionEntry,
  outputText?: string,
): ScenarioResult {
  const checkResults = scenario.checks.map((check) => evaluateCheck(check, entry, outputText));
  return {
    scenarioId: scenario.id,
    passed: checkResults.every((r) => r.passed),
    checkResults,
    timestamp: new Date().toISOString(),
  };
}

// ═════════════════════════════════════════════════════════
// Internal helpers
// ═════════════════════════════════════════════════════════

const VALID_ENTRY_STATUSES: readonly AutoresearchEntryStatus[] = [
  "keep", "discard", "crash", "blocked", "pending",
];

function evaluateCheck(
  check: ScenarioCheck,
  entry: AutoresearchSessionEntry,
  outputText: string | undefined,
): CheckResult {
  switch (check.type) {
    case "metric_improved":
      return evaluateMetricImproved(check, entry);
    case "metric_threshold":
      return evaluateMetricThreshold(check, entry);
    case "output_schema":
      return evaluateOutputSchema(check, outputText);
    case "regex":
      return evaluateRegex(check, outputText);
    case "status":
      return evaluateStatus(check, entry);
    default:
      return { check, passed: false, reason: `unknown check type: ${check.type}` };
  }
}

function evaluateMetricImproved(check: ScenarioCheck, entry: AutoresearchSessionEntry): CheckResult {
  if (entry.metricBefore === undefined || entry.metricAfter === undefined) {
    return { check, passed: false, reason: "metricBefore or metricAfter is undefined" };
  }
  if (entry.metricAfter >= entry.metricBefore) {
    return { check, passed: false, reason: `metricAfter (${entry.metricAfter}) >= metricBefore (${entry.metricBefore})` };
  }
  return { check, passed: true };
}

function evaluateMetricThreshold(check: ScenarioCheck, entry: AutoresearchSessionEntry): CheckResult {
  const threshold = check.threshold;
  if (typeof threshold !== "number") {
    return { check, passed: false, reason: "threshold not configured" };
  }
  if (entry.metricAfter === undefined) {
    return { check, passed: false, reason: "metricAfter is undefined" };
  }
  if (entry.metricAfter > threshold) {
    return { check, passed: false, reason: `metricAfter (${entry.metricAfter}) > threshold (${threshold})` };
  }
  return { check, passed: true };
}

function evaluateOutputSchema(check: ScenarioCheck, outputText: string | undefined): CheckResult {
  const sections = check.required_sections;
  if (!Array.isArray(sections) || !sections.every((s) => typeof s === "string")) {
    return { check, passed: false, reason: "required_sections not configured" };
  }
  if (outputText === undefined) {
    return { check, passed: false, reason: "outputText not provided" };
  }
  const missing = (sections as string[]).find((s) => !outputText.includes(s));
  if (missing) {
    return { check, passed: false, reason: `missing required section: "${missing}"` };
  }
  return { check, passed: true };
}

function evaluateRegex(check: ScenarioCheck, outputText: string | undefined): CheckResult {
  const pattern = check.pattern;
  if (typeof pattern !== "string") {
    return { check, passed: false, reason: "pattern not configured" };
  }
  let regex: RegExp;
  try {
    regex = new RegExp(pattern);
  } catch (err) {
    return { check, passed: false, reason: `invalid regex pattern: ${(err as Error).message}` };
  }
  if (outputText === undefined) {
    return { check, passed: false, reason: "outputText not provided" };
  }
  if (!regex.test(outputText)) {
    return { check, passed: false, reason: `pattern /${pattern}/ did not match outputText` };
  }
  return { check, passed: true };
}

function evaluateStatus(check: ScenarioCheck, entry: AutoresearchSessionEntry): CheckResult {
  const expected = check.expected;
  if (typeof expected !== "string" || !VALID_ENTRY_STATUSES.includes(expected as AutoresearchEntryStatus)) {
    return { check, passed: false, reason: "expected not configured" };
  }
  if (entry.status !== expected) {
    return { check, passed: false, reason: `expected status ${expected} but got ${entry.status}` };
  }
  return { check, passed: true };
}
