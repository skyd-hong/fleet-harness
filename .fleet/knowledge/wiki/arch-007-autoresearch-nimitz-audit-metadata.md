---
id: "arch-007-autoresearch-nimitz-audit-metadata"
title: "Architecture - 007 Autoresearch Nimitz Audit Metadata"
tags: ["architecture", "autoresearch", "nimitz", "session-log", "audit", "fleet-core", "current"]
created: "2026-05-18T17:26:55.439Z"
updated: "2026-05-18T17:26:55.439Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-007-autoresearch-nimitz-audit-metadata-source-6bb15f1a.md"
---
# Architecture - 007 Autoresearch Nimitz Audit Metadata

Autoresearch Nimitz validation is recorded as optional audit metadata on existing session entries. It does not create a new protocol, state machine, carrier dispatch hook, or JSONL event type.

## Decision

Add optional nested `nimitzReview` metadata to `AutoresearchSessionEntry`:

```ts
nimitzReview?: {
  preValidation?: {
    decision: "approved" | "needs_revision" | "rejected" | "inconclusive";
    carrierJobId: string;
    timestamp: string;
    summary: string;
    checkOutcomes?: {
      agenda?: "pass" | "fail" | "unknown";
      score?: "pass" | "fail" | "unknown";
      evaluationAxis?: "pass" | "fail" | "unknown";
      evidence?: "pass" | "fail" | "unknown";
    };
    concerns?: string[];
    followUps?: string[];
  };
  postApplication?: {
    decision: "validated" | "needs_revision" | "rejected" | "inconclusive";
    carrierJobId: string;
    timestamp: string;
    summary: string;
    checkOutcomes?: {
      agenda?: "pass" | "fail" | "unknown";
      score?: "pass" | "fail" | "unknown";
      evaluationAxis?: "pass" | "fail" | "unknown";
      evidence?: "pass" | "fail" | "unknown";
    };
    concerns?: string[];
    followUps?: string[];
  };
};
```

## Session Log Contract

The Autoresearch session log remains one JSONL line per agenda item attempt:

```text
.fleet/autoresearch/sessions/{sessionId}.jsonl
```

`nimitzReview` is metadata inside the same final agenda item entry when available. Pre-validation and post-application review must not be appended as separate validation-only lines, because iteration counting and latest-entry scenario evaluation are line-based.

If post-application review is deferred until session closure, report the deferred review in the final report rather than creating an extra JSONL line.

## Rationale

Optional nested metadata preserves backward compatibility with existing session entries and readers. The store appends raw `JSON.stringify(entry)` lines and reads them back with `JSON.parse`, so enriched entries remain ordinary session entries.

Separate validation event entries would contaminate line-based iteration counts and could make the scenario runner evaluate a validation event instead of the latest agenda item attempt. A nested shape keeps the session log agenda-item-result oriented.

## Reader Compatibility

Existing readers remain structurally unchanged:

- `readSessionEntries()` parses each JSONL line back into `AutoresearchSessionEntry`.
- Scenario evaluation uses existing status and metric fields.
- Max iteration checks count session lines.
- Old entries without `nimitzReview` remain valid.

## Boundary

This audit metadata improves traceability only. It does not:

- automatically dispatch Nimitz;
- parse arbitrary Nimitz prose into structured output;
- change ordinary coding-agent flow;
- register a new Autoresearch protocol;
- change the meaning of `status`.

`status` remains the applied agenda-item outcome. Nimitz decisions are audit evidence, not an override of the item result.