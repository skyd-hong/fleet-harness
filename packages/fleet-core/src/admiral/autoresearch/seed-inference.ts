export type AutoresearchSeedIntent = "autoresearch" | "self_improvement" | "unknown";

export type AutoresearchSeedSignalStrength = "strong" | "medium" | "none";

export type AutoresearchSeedSignalType =
  | "structured_tag"
  | "metadata_anchor"
  | "packet_shape";

export interface AutoresearchSeedInferenceInput {
  readonly body: string;
  readonly summary?: string;
  readonly target?: string;
  readonly title?: string;
  readonly aliases?: readonly string[];
  readonly tags?: readonly string[];
}

export interface AutoresearchSeedSignal {
  readonly type: AutoresearchSeedSignalType;
  readonly field: string;
  readonly value: string;
}

export interface AutoresearchSeedInferenceResult {
  readonly intent: AutoresearchSeedIntent;
  readonly signalStrength: AutoresearchSeedSignalStrength;
  readonly signals: readonly AutoresearchSeedSignal[];
  readonly interpretation: string;
}

interface ParsedSeedBody {
  readonly body: string;
  readonly title?: string;
  readonly aliases: readonly string[];
  readonly tags: readonly string[];
}

interface NormalizedSeedInput {
  readonly body: string;
  readonly summary: string;
  readonly target: string;
  readonly title: string;
  readonly aliases: readonly string[];
  readonly tags: readonly string[];
}

interface MetadataAnchor {
  readonly value: string;
  readonly intent: Exclude<AutoresearchSeedIntent, "unknown">;
}

const SIGNAL_INTERPRETATION =
  "signalStrength describes metadata explicitness only; it does not measure topic quality, importance, correctness, or execution priority.";

const AUTORESEARCH_TAGS = new Set(["autoresearch"]);

const SELF_IMPROVEMENT_TAGS = new Set(["self-improvement", "self improvement", "self_improvement"]);

const METADATA_ANCHORS: readonly MetadataAnchor[] = [
  { value: "autoresearch", intent: "autoresearch" },
  { value: "auto research", intent: "autoresearch" },
  { value: "자기개선", intent: "autoresearch" },
  { value: "개선 어젠다", intent: "autoresearch" },
  { value: "fleet improvement proposal", intent: "self_improvement" },
  { value: "fleet self-improvement", intent: "self_improvement" },
  { value: "self-improvement", intent: "self_improvement" },
  { value: "self improvement", intent: "self_improvement" },
  { value: "improvement capture", intent: "self_improvement" },
];

const PACKET_TERMS = {
  hypothesis: ["hypothesis"],
  baseline: ["baseline"],
  metrics: ["metrics", "evidence", "metrics / evidence"],
  staging: ["fleet wiki staging", "fleet wiki entry", "fleet wiki queue", "staging"],
  approval: ["human approval", "approval gate", "explicit approval"],
};

export function inferAutoresearchSeedMetadata(
  input: AutoresearchSeedInferenceInput,
): AutoresearchSeedInferenceResult {
  const normalized = normalizeSeedInput(input);
  const signals = [
    ...collectStructuredTagSignals(normalized),
    ...collectMetadataAnchorSignals(normalized),
    ...collectPacketShapeSignals(normalized.body),
  ];

  return {
    intent: inferIntent(signals),
    signalStrength: inferSignalStrength(signals),
    signals,
    interpretation: SIGNAL_INTERPRETATION,
  };
}

function normalizeSeedInput(input: AutoresearchSeedInferenceInput): NormalizedSeedInput {
  const parsed = parseSeedBody(input.body);
  return {
    body: parsed.body,
    summary: input.summary ?? "",
    target: input.target ?? "",
    title: input.title ?? parsed.title ?? "",
    aliases: uniqueStrings([...(input.aliases ?? []), ...parsed.aliases]),
    tags: uniqueStrings([...(input.tags ?? []), ...parsed.tags]),
  };
}

function parseSeedBody(body: string): ParsedSeedBody {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { body, aliases: [], tags: [] };
    }
    const record = parsed as Record<string, unknown>;
    return {
      body: typeof record.body === "string" ? record.body : body,
      title: typeof record.title === "string" ? record.title : undefined,
      aliases: toStringArray(record.aliases),
      tags: toStringArray(record.tags),
    };
  } catch {
    return { body, aliases: [], tags: [] };
  }
}

function collectStructuredTagSignals(input: NormalizedSeedInput): AutoresearchSeedSignal[] {
  const signals: AutoresearchSeedSignal[] = [];
  for (const tag of input.tags) {
    const normalized = normalizeToken(tag);
    if (AUTORESEARCH_TAGS.has(normalized) || SELF_IMPROVEMENT_TAGS.has(normalized)) {
      signals.push({ type: "structured_tag", field: "tags", value: tag });
    }
  }
  return signals;
}

function collectMetadataAnchorSignals(input: NormalizedSeedInput): AutoresearchSeedSignal[] {
  const fields = [
    { field: "title", value: input.title },
    { field: "summary", value: input.summary },
    { field: "target", value: input.target },
    ...input.aliases.map((value) => ({ field: "aliases", value })),
  ];
  const signals: AutoresearchSeedSignal[] = [];

  for (const { field, value } of fields) {
    const normalizedValue = normalizeToken(value);
    if (!normalizedValue) continue;
    const anchor = METADATA_ANCHORS.find((candidate) => normalizedValue.includes(candidate.value));
    if (anchor) signals.push({ type: "metadata_anchor", field, value: anchor.value });
  }

  return signals;
}

function collectPacketShapeSignals(body: string): AutoresearchSeedSignal[] {
  const normalizedBody = normalizeToken(body);
  if (!hasAllPacketTerms(normalizedBody)) return [];
  return [{ type: "packet_shape", field: "body", value: "complete verification packet" }];
}

function inferIntent(signals: readonly AutoresearchSeedSignal[]): AutoresearchSeedIntent {
  for (const signal of signals) {
    const value = normalizeToken(signal.value);
    if (signal.type === "structured_tag" && AUTORESEARCH_TAGS.has(value)) return "autoresearch";
    if (signal.type === "structured_tag" && SELF_IMPROVEMENT_TAGS.has(value)) return "self_improvement";
    const anchor = METADATA_ANCHORS.find((candidate) => value.includes(candidate.value));
    if (anchor) return anchor.intent;
  }
  if (signals.some((signal) => signal.type === "packet_shape")) return "self_improvement";
  return "unknown";
}

function inferSignalStrength(signals: readonly AutoresearchSeedSignal[]): AutoresearchSeedSignalStrength {
  if (signals.some((signal) => signal.type === "structured_tag")) return "strong";
  if (signals.some((signal) => signal.type === "metadata_anchor" || signal.type === "packet_shape")) return "medium";
  return "none";
}

function hasAllPacketTerms(value: string): boolean {
  return Object.values(PACKET_TERMS).every((terms) => terms.some((term) => value.includes(term)));
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = normalizeToken(trimmed);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}
