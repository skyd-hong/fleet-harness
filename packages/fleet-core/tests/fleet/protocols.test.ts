import { afterEach, describe, expect, it } from "vitest";

import { FLEET_ROLE_PROMPT, FLEET_ROLE_PROMPT_NEUTRAL, buildRuntimeContextPrompt, buildSystemPrompt } from "../../src/admiral/prompts.js";
import { getActiveProtocol, getAllProtocols } from "../../src/admiral/protocols/index.js";
import { AUTORESEARCH_LOOP } from "../../src/admiral/protocols/standing-orders/index.js";
import { initSettingsService, resetSettingsService } from "../../src/infra/settings/runtime.js";
import type { CoreSettingsAPI, SectionDisplayConfig } from "../../src/infra/settings/types.js";

describe("Admiral protocols", () => {
  afterEach(() => {
    resetSettingsService();
  });

  it("registers Fleet Action as the only built-in protocol", () => {
    expect(getAllProtocols().map((protocol) => protocol.id)).toEqual(["fleet-action"]);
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

  it("describes the seed briefing and Nimitz validation gates in both role prompts", () => {
    for (const prompt of [FLEET_ROLE_PROMPT, FLEET_ROLE_PROMPT_NEUTRAL]) {
      expect(prompt).toContain("Autoresearch seed briefing");
      expect(prompt).toContain("before Enterprise agenda generation");
      expect(prompt).toContain("Do not auto-run the manual seed-briefing command");
      expect(prompt).toContain("Enterprise is the live runtime carrier");
      expect(prompt).toContain("require Nimitz to pre-validate");
      expect(prompt).toContain("evaluationAxis is the concrete validation lens");
      expect(prompt).toContain("post-application review");
    }
  });

  it("requires Nimitz validation before autoresearch execution and closure", () => {
    expect(AUTORESEARCH_LOOP.prompt).toContain("Autoresearch seed briefing already existed in context");
    expect(AUTORESEARCH_LOOP.prompt).toContain("Nimitz has returned an approved pre-validation");
    expect(AUTORESEARCH_LOOP.prompt).toContain("Evaluation Axis Contract");
    expect(AUTORESEARCH_LOOP.prompt).toContain("evaluationAxis");
    expect(AUTORESEARCH_LOOP.prompt).toContain("Pre-Execution Nimitz Feedback Loop");
    expect(AUTORESEARCH_LOOP.prompt).toContain("needs_revision");
    expect(AUTORESEARCH_LOOP.prompt).toContain("\"nimitzReview\"");
    expect(AUTORESEARCH_LOOP.prompt).toContain("same agenda item entry");
    expect(AUTORESEARCH_LOOP.prompt).toContain("Pre-Closure Review");
    expect(AUTORESEARCH_LOOP.prompt).toContain("post-application review");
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
