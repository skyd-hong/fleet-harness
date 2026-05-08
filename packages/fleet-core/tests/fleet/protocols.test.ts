import { afterEach, describe, expect, it, vi } from "vitest";

import { buildRuntimeContextPrompt, buildSystemPrompt } from "../../src/admiral/prompts.js";
import {
  buildSelfImprovementCaptureDirective,
  getActiveProtocol,
  getAllProtocols,
} from "../../src/admiral/protocols/index.js";
import { getAllStandingOrders } from "../../src/admiral/protocols/standing-orders/index.js";
import { createFleetCoreRuntime } from "../../src/public/runtime.js";
import { initSettingsService, resetSettingsService } from "../../src/infra/settings/runtime.js";
import { setSelfImprovementCaptureEnabled } from "../../src/runtime-flags.js";
import type { CoreSettingsAPI, SectionDisplayConfig } from "../../src/infra/settings/types.js";

describe("Admiral protocols", () => {
  afterEach(() => {
    resetSettingsService();
    setSelfImprovementCaptureEnabled(false);
    vi.unstubAllEnvs();
  });

  it("registers Fleet Action as the only built-in protocol", () => {
    expect(getAllProtocols().map((protocol) => protocol.id)).toEqual(["fleet-action"]);
  });

  it("registers standing orders in prompt injection order", () => {
    expect(getAllStandingOrders().map((order) => order.id)).toEqual([
      "carrier-operations-policy",
      "deep-dive",
      "result-integrity",
    ]);
  });

  it("falls back to Fleet Action when persisted settings reference a removed protocol", () => {
    const settings = new MemorySettingsService({
      admiral: { activeProtocol: "positive-control" },
    });
    initSettingsService(settings);

    expect(getActiveProtocol().id).toBe("fleet-action");
    expect(buildRuntimeContextPrompt("hello")).toContain("<current_protocol>fleet-action</current_protocol>");
  });

  it("omits Positive Control doctrine from the system prompt catalog", () => {
    const prompt = buildSystemPrompt();

    expect(prompt).toContain("Fleet Action Protocol");
    expect(prompt).not.toContain("Positive Control");
    expect(prompt).not.toContain("positive-control");
    expect(prompt).not.toContain("Standing Orders**: suspended");
    expect(prompt).not.toContain("Control Mode");
  });

  it("omits automatic Self-Improvement Capture doctrine by default", () => {
    const prompt = buildSystemPrompt();

    expect(prompt).not.toContain("Self-Improvement Capture Standing Order");
    expect(getAllStandingOrders().map((order) => order.id)).not.toContain("self-improvement-capture");
  });

  it("includes automatic Self-Improvement Capture doctrine when the runtime flag is enabled", () => {
    setSelfImprovementCaptureEnabled(true);
    const prompt = buildSystemPrompt();

    expect(prompt).toContain("Self-Improvement Capture Standing Order");
    expect(prompt).toContain("**Hypothesis**");
    expect(prompt).toContain("**Baseline**");
    expect(prompt).toContain("**Metrics / Evidence**");
    expect(prompt).toContain("**Fleet Wiki staging**");
    expect(prompt).toContain("**Human approval gate**");
    expect(prompt).toContain("**No auto-merge**");
    expect(prompt).toContain("**No direct runtime mutation**");
    expect(prompt).toContain("Before proposing implementation");
    expect(prompt).toContain("Do not write Fleet Wiki files during capture");
    expect(prompt).toContain("Do not treat staging as approval");
    expect(prompt).toContain("before implementation, merge, release, or activation");
    expect(getAllStandingOrders().map((order) => order.id)).toContain("self-improvement-capture");
  });

  it("resets automatic Self-Improvement Capture runtime flag on shutdown", async () => {
    const runtime = createFleetCoreRuntime({
      dataDir: "__fleet-core-test__",
      selfImprovementCapture: true,
    });

    expect(buildSystemPrompt()).toContain("Self-Improvement Capture Standing Order");

    await runtime.shutdown();

    expect(buildSystemPrompt()).not.toContain("Self-Improvement Capture Standing Order");
  });

  it("includes automatic Self-Improvement Capture doctrine when the env flag is enabled", () => {
    vi.stubEnv("FLEET_SELF_IMPROVEMENT_CAPTURE", "1");

    expect(buildSystemPrompt()).toContain("Self-Improvement Capture Standing Order");
  });

  it("keeps automatic Self-Improvement Capture prompt-only without autonomous runtime changes", () => {
    setSelfImprovementCaptureEnabled(true);
    const prompt = buildSystemPrompt();

    expect(prompt).toContain("does not add tools, widen executor MCP access");
    expect(prompt).toContain("Never mutate live runtime state");
    expect(prompt).toContain("tool registry, executor MCP whitelist");
    expect(prompt).toContain("Fleet Wiki queued/raw files");
  });

  it("builds a manual Self-Improvement Capture directive independently of the env flag", () => {
    const directive = buildSelfImprovementCaptureDirective({ session: { branchId: "branch-1" } });

    expect(directive).toContain("Run Self-Improvement Capture");
    expect(directive).toContain("Hypothesis");
    expect(directive).toContain("Baseline");
    expect(directive).toContain("Metrics / Evidence");
    expect(directive).toContain("Fleet Wiki staging");
    expect(directive).toContain("Human approval gate");
    expect(directive).toContain("Do not implement, merge, release, activate");
    expect(directive).toContain("widen executor MCP access");
    expect(directive).toContain("write Fleet Wiki queued/raw files");
    expect(directive).toContain("Base the capture on the current conversation/session history");
    expect(directive).toContain("Current branch: `branch-1`");
  });
});

class MemorySettingsService implements CoreSettingsAPI {
  private readonly sections = new Map<string, unknown>();

  constructor(seed: Record<string, unknown>) {
    for (const [key, value] of Object.entries(seed)) {
      this.sections.set(key, value);
    }
  }

  load<T = Record<string, unknown>>(sectionKey: string): T {
    return (this.sections.get(sectionKey) ?? {}) as T;
  }

  save(sectionKey: string, data: unknown): void {
    this.sections.set(sectionKey, data);
  }

  registerSection(_config: SectionDisplayConfig): void {
    // 테스트용 메모리 설정 서비스에서는 표시 섹션 등록이 필요 없다.
  }

  unregisterSection(_sectionKey: string): void {
    // 테스트용 메모리 설정 서비스에서는 표시 섹션 해제가 필요 없다.
  }

  getSections(): SectionDisplayConfig[] {
    return [];
  }
}
