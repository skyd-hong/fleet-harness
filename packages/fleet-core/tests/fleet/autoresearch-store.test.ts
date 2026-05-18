import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let testHomeDir = "";

beforeEach(() => {
  testHomeDir = fs.mkdtempSync(path.join(os.tmpdir(), "fleet-core-autoresearch-store-"));
  vi.resetModules();
  vi.doMock("node:os", async (importOriginal) => {
    const actual = await importOriginal<typeof import("node:os")>();
    return {
      ...actual,
      homedir: () => testHomeDir,
    };
  });
});

afterEach(() => {
  vi.doUnmock("node:os");
  vi.resetModules();
  cleanupTestHome();
});

describe("autoresearch store", () => {
  it("round-trips optional Nimitz review audit metadata in a single session entry line", async () => {
    const store = await import("../../src/admiral/autoresearch/store.js");

    await store.appendSessionEntry("session-alpha", {
      id: "entry-1",
      timestamp: "2026-05-19T00:00:00.000Z",
      dimension: "code_quality",
      agendaItemId: "agenda-1",
      description: "Reduce lint violations in the carrier registry",
      status: "keep",
      metricBefore: 12,
      metricAfter: 3,
      carrierJobIds: ["genesis:job-1"],
      nimitzReview: {
        preValidation: {
          decision: "approved",
          carrierJobId: "nimitz:job-pre",
          timestamp: "2026-05-19T00:01:00.000Z",
          summary: "Agenda and score are adequate for execution.",
          checkOutcomes: {
            agenda: "pass",
            score: "pass",
            evaluationAxis: "unknown",
            evidence: "pass",
          },
          concerns: ["Evaluation axis should be confirmed after implementation."],
        },
        postApplication: {
          decision: "validated",
          carrierJobId: "nimitz:job-post",
          timestamp: "2026-05-19T00:05:00.000Z",
          summary: "Outcome remains aligned with the original agenda intent.",
          checkOutcomes: {
            agenda: "pass",
            score: "pass",
            evaluationAxis: "pass",
            evidence: "pass",
          },
          followUps: ["Re-run Enterprise only if new code-quality regressions appear."],
        },
      },
    });

    const entries = await store.readSessionEntries("session-alpha");
    const sessionPath = path.join(testHomeDir, ".fleet", "autoresearch", "sessions", "session-alpha.jsonl");
    const rawLines = fs.readFileSync(sessionPath, "utf8").trim().split("\n");

    expect(rawLines).toHaveLength(1);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: "entry-1",
      nimitzReview: {
        preValidation: {
          decision: "approved",
          carrierJobId: "nimitz:job-pre",
          checkOutcomes: {
            agenda: "pass",
            score: "pass",
            evaluationAxis: "unknown",
            evidence: "pass",
          },
        },
        postApplication: {
          decision: "validated",
          carrierJobId: "nimitz:job-post",
          checkOutcomes: {
            agenda: "pass",
            score: "pass",
            evaluationAxis: "pass",
            evidence: "pass",
          },
        },
      },
    });
  });

  it("keeps scenario evaluation backward-compatible when Nimitz review metadata is present", async () => {
    const scenario = await import("../../src/admiral/autoresearch/scenario.js");

    const result = scenario.runScenario({
      id: "scenario-alpha",
      dimension: "code_quality",
      description: "Metric regression guard",
      checks: [
        { type: "metric_improved" },
        { type: "status", expected: "keep" },
      ],
    }, {
      id: "entry-1",
      timestamp: "2026-05-19T00:00:00.000Z",
      dimension: "code_quality",
      agendaItemId: "agenda-1",
      description: "Reduce lint violations in the carrier registry",
      status: "keep",
      metricBefore: 12,
      metricAfter: 3,
      nimitzReview: {
        preValidation: {
          decision: "needs_revision",
          carrierJobId: "nimitz:job-pre",
          timestamp: "2026-05-19T00:01:00.000Z",
          summary: "Execution can proceed after axis clarification.",
        },
      },
    });

    expect(result.passed).toBe(true);
    expect(result.checkResults).toHaveLength(2);
    expect(result.checkResults.every((check) => check.passed)).toBe(true);
  });
});

function cleanupTestHome(): void {
  try {
    if (testHomeDir.length > 0) {
      fs.rmSync(testHomeDir, { force: true, recursive: true });
    }
  } catch {
    // Best-effort cleanup for temporary test homes.
  } finally {
    testHomeDir = "";
  }
}
