import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import { enqueuePatch, listQueue, parsePatch, resolveMemoryPaths } from "@sbluemin/fleet-wiki";

import { registerFleetPiCommands } from "../../src/fleet.js";

const cleanupPaths: string[] = [];

afterEach(async () => {
  await Promise.all(cleanupPaths.splice(0).map((target) => rm(target, { recursive: true, force: true })));
});

describe("admiral capture command", () => {
  it("registers fleet:admiral:capture and dispatches a follow-up directive with session context", async () => {
    const registerCommand = vi.fn();
    const sendUserMessage = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage } as any);

    const captureCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:capture");
    expect(captureCall).toBeDefined();
    expect(captureCall![1]).toEqual(expect.objectContaining({
      description: "Self-Improvement Capture 요청",
    }));

    await captureCall![1].handler([], makeContext([
      {
        type: "message",
        message: { role: "user", content: [{ type: "text", text: "Capture this improvement." }] },
      },
    ], { notify }));

    expect(sendUserMessage).toHaveBeenCalledTimes(1);
    expect(sendUserMessage).toHaveBeenCalledWith(expect.stringContaining("Run Self-Improvement Capture"), {
      deliverAs: "followUp",
    });
    expect(sendUserMessage).toHaveBeenCalledWith(expect.stringContaining("widen executor MCP access"), {
      deliverAs: "followUp",
    });
    expect(sendUserMessage).toHaveBeenCalledWith(expect.stringContaining("Current branch: `branch-1`"), {
      deliverAs: "followUp",
    });
    expect(notify).toHaveBeenCalledWith("Self-Improvement Capture 지시를 Admiral 후속 턴에 전달했습니다.", "info");
  });

  it("does not dispatch when the current branch has no usable history", async () => {
    const registerCommand = vi.fn();
    const sendUserMessage = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage } as any);

    const captureCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:capture");
    await captureCall![1].handler([], makeContext([], { notify }));

    expect(sendUserMessage).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith("현재 세션에서 캡처할 대화/작업 이력이 없어 Self-Improvement Capture를 시작할 수 없습니다.", "warning");
  });

  it("registers fleet:admiral:backlog and renders tag-only inferred self-improvement queue matches read-only", async () => {
    const root = await makeTempRoot();
    const matchedId = await seedPatch(root, {
      id: "tagged-alpha",
      summary: "Capture proposal",
      target: "wiki/tagged-alpha.md",
      tags: ["self-improvement"],
      body: "Queued proposal pending review.",
    });
    await seedPatch(root, {
      id: "ordinary-alpha",
      summary: "Ordinary project note",
      target: "wiki/ordinary-alpha.md",
      body: "A regular project note without matching terms.",
    });
    await seedPatch(root, {
      id: "generic-evidence-alpha",
      summary: "Fleet Wiki evidence baseline",
      target: "wiki/generic-evidence-alpha.md",
      body: "Baseline observations and evidence for a normal Fleet Wiki entry.",
    });
    const registerCommand = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage: vi.fn() } as any);

    const backlogCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:backlog");
    expect(backlogCall).toBeDefined();
    expect(backlogCall![1]).toEqual(expect.objectContaining({
      description: "Self-Improvement Capture backlog 보기",
    }));

    await backlogCall![1].handler([], makeContext([], { cwd: root, notify }));

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Self-Improvement backlog (1, inferred):"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("[inferred]"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining(matchedId), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Capture proposal"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("wiki/tagged-alpha.md"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("pending"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("reason: matched structured tag \"self-improvement\""), "info");
    expect(notify).toHaveBeenCalledWith(expect.not.stringContaining("ordinary-alpha"), "info");
    expect(notify).toHaveBeenCalledWith(expect.not.stringContaining("generic-evidence-alpha"), "info");

    expect((await listQueue(resolveMemoryPaths(root))).map((item) => item.meta.status)).toEqual(["pending", "pending", "pending"]);
  });

  it("includes a complete capture verification packet without an explicit anchor", async () => {
    const root = await makeTempRoot();
    const matchedId = await seedPatch(root, {
      id: "capture-packet-alpha",
      summary: "Capture verification packet",
      target: "wiki/capture-packet-alpha.md",
      body: "Hypothesis: improve routing. Baseline: current results vary. Metrics / Evidence: compare review misses. Fleet Wiki staging: queue this proposal. Human approval gate: require explicit approval.",
    });
    await seedPatch(root, {
      id: "generic-baseline-beta",
      summary: "Baseline and evidence report",
      target: "wiki/generic-baseline-beta.md",
      body: "Baseline and evidence are recorded for ordinary project documentation.",
    });
    const registerCommand = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage: vi.fn() } as any);

    const backlogCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:backlog");
    await backlogCall![1].handler([], makeContext([], { cwd: root, notify }));

    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Self-Improvement backlog (1, inferred):"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining(matchedId), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("reason: matched complete capture packet shape"), "info");
    expect(notify).toHaveBeenCalledWith(expect.not.stringContaining("generic-baseline-beta"), "info");

    expect((await listQueue(resolveMemoryPaths(root))).map((item) => item.meta.status)).toEqual(["pending", "pending"]);
  });

  it("includes a structured metadata-anchor backlog item without a self-improvement tag", async () => {
    const root = await makeTempRoot();
    const matchedId = await seedPatch(root, {
      id: "metadata-anchor-alpha",
      summary: "Fleet improvement proposal",
      target: "wiki/metadata-anchor-alpha.md",
      title: "Backlog candidate",
      aliases: ["capture backlog candidate"],
      tags: [],
      body: "Queued proposal pending review.",
    });
    await seedPatch(root, {
      id: "ordinary-metadata-alpha",
      summary: "Ordinary proposal",
      target: "wiki/ordinary-metadata-alpha.md",
      title: "Routine backlog candidate",
      aliases: ["regular backlog candidate"],
      tags: [],
      body: "Queued proposal pending review.",
    });
    const registerCommand = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage: vi.fn() } as any);

    const backlogCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:backlog");
    await backlogCall![1].handler([], makeContext([], { cwd: root, notify }));

    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Self-Improvement backlog (1, inferred):"), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining(matchedId), "info");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("reason: matched structured metadata anchor \"fleet improvement proposal\""), "info");
    expect(notify).toHaveBeenCalledWith(expect.not.stringContaining("ordinary-metadata-alpha"), "info");

    expect((await listQueue(resolveMemoryPaths(root))).map((item) => item.meta.status)).toEqual(["pending", "pending"]);
  });

  it("reports an empty inferred self-improvement backlog without mutating the queue", async () => {
    const root = await makeTempRoot();
    await seedPatch(root, {
      id: "ordinary-beta",
      summary: "Ordinary project note",
      target: "wiki/ordinary-beta.md",
      body: "A regular project note without matching terms.",
    });
    const registerCommand = vi.fn();
    const notify = vi.fn();

    registerFleetPiCommands({ registerCommand, sendUserMessage: vi.fn() } as any);

    const backlogCall = registerCommand.mock.calls.find(([name]) => name === "fleet:admiral:backlog");
    await backlogCall![1].handler([], makeContext([], { cwd: root, notify }));

    expect(notify).toHaveBeenCalledWith("Self-Improvement backlog: inferred matches 없음 (pending Fleet Wiki queue 기준)", "info");
    expect((await listQueue(resolveMemoryPaths(root))).map((item) => item.meta.status)).toEqual(["pending"]);
  });
});

function makeContext(
  branchEvents: any[],
  overrides: {
    cwd?: string;
    notify?: ReturnType<typeof vi.fn>;
  } = {},
): any {
  const branch = [...branchEvents];
  return {
    cwd: overrides.cwd ?? process.cwd(),
    sessionManager: {
      getBranch: () => branch,
      getSessionId: () => "branch-1",
    },
    ui: {
      notify: overrides.notify ?? vi.fn(),
    },
  };
}

async function seedPatch(
  root: string,
  input: {
    id: string;
    summary: string;
    target: string;
    title?: string;
    aliases?: string[];
    tags?: string[];
    body: string;
  },
): Promise<string> {
  const paths = resolveMemoryPaths(root);
  const body = JSON.stringify({
    id: input.id,
    title: input.title ?? input.id,
    tags: input.tags ?? [],
    created: "2026-04-26T00:00:00.000Z",
    updated: "2026-04-26T00:00:00.000Z",
    version: 1,
    ...(input.aliases ? { aliases: input.aliases } : {}),
    body: input.body,
  });
  const patch = await parsePatch(`---
op: "create_wiki"
target: "${input.target}"
summary: "${input.summary}"
proposer: "test"
created: "2026-04-26T00:00:00.000Z"
---
${body}`);
  return enqueuePatch(patch, paths);
}

async function makeTempRoot(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "fleet-admiral-backlog-"));
  cleanupPaths.push(root);
  return root;
}
