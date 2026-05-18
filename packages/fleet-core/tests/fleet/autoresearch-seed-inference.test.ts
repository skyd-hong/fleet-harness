import { describe, expect, it } from "vitest";

import { inferAutoresearchSeedMetadata } from "../../src/admiral/autoresearch/seed-inference.js";

describe("autoresearch seed inference", () => {
  it("treats structured autoresearch tags as strong metadata signals", () => {
    const result = inferAutoresearchSeedMetadata({
      body: "Queued proposal pending review.",
      tags: ["autoresearch"],
    });

    expect(result.intent).toBe("autoresearch");
    expect(result.signalStrength).toBe("strong");
    expect(result.signals).toContainEqual({
      type: "structured_tag",
      field: "tags",
      value: "autoresearch",
    });
  });

  it("treats structured self-improvement tags as strong metadata signals", () => {
    const result = inferAutoresearchSeedMetadata({
      body: "Queued proposal pending review.",
      tags: ["self-improvement"],
    });

    expect(result.intent).toBe("self_improvement");
    expect(result.signalStrength).toBe("strong");
  });

  it("uses metadata anchors without requiring tags", () => {
    const result = inferAutoresearchSeedMetadata({
      body: "Queued proposal pending review.",
      summary: "Fleet improvement proposal",
      title: "Backlog candidate",
      aliases: ["capture backlog candidate"],
    });

    expect(result.intent).toBe("self_improvement");
    expect(result.signalStrength).toBe("medium");
    expect(result.signals).toContainEqual({
      type: "metadata_anchor",
      field: "summary",
      value: "fleet improvement proposal",
    });
  });

  it("recognizes complete verification packet shape as a medium signal", () => {
    const result = inferAutoresearchSeedMetadata({
      body:
        "Hypothesis: improve routing. Baseline: current results vary. " +
        "Metrics / Evidence: compare review misses. Fleet Wiki staging: queue this proposal. " +
        "Human approval gate: require explicit approval.",
    });

    expect(result.intent).toBe("self_improvement");
    expect(result.signalStrength).toBe("medium");
    expect(result.signals).toContainEqual({
      type: "packet_shape",
      field: "body",
      value: "complete verification packet",
    });
  });

  it("does not overclassify ordinary baseline and evidence notes", () => {
    const result = inferAutoresearchSeedMetadata({
      body: "Baseline and evidence are recorded for ordinary project documentation.",
      summary: "Architecture note",
    });

    expect(result.intent).toBe("unknown");
    expect(result.signalStrength).toBe("none");
    expect(result.signals).toEqual([]);
  });

  it("frames signalStrength as metadata explicitness, not quality or priority", () => {
    const result = inferAutoresearchSeedMetadata({
      body: "Routine session note.",
    });

    expect(result.interpretation).toContain("metadata explicitness only");
    expect(result.interpretation).toContain("does not measure topic quality");
    expect(result.signalStrength).toBe("none");
  });
});
