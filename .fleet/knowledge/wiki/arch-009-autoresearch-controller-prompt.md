---
id: "arch-009-autoresearch-controller-prompt"
title: "Architecture - 009 Autoresearch Controller Prompt"
tags: ["architecture", "autoresearch", "controller-prompt", "orchestration", "fleet-core", "fleet-harness", "current"]
created: "2026-05-18T18:11:31.535Z"
updated: "2026-05-18T18:11:31.535Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-009-autoresearch-controller-prompt-source-02e613f7.md"
---
# Architecture - 009 Autoresearch Controller Prompt

Autoresearch uses a single controller prompt helper to turn seed briefing context into an Admiral-controlled orchestration follow-up. This is not a runtime controller, state machine, protocol, output parser, or automatic dispatch hook.

## Decision

Add `buildAutoresearchControllerPrompt(...)` under `packages/fleet-core/src/admiral/autoresearch/` and export it through `admiral.autoresearch`.

The existing harness command `fleet:autoresearch:briefing` remains the entrypoint, but its follow-up message becomes a controller prompt rather than a seed-briefing-only prompt. This avoids adding multiple temporary commands while giving the Admiral one coherent flow surface.

## Ordered Flow

The controller prompt lays out the Autoresearch flow in this order:

1. Treat seed briefing as advisory context, not an allowlist.
2. Dispatch Enterprise for agenda generation and proposed score / metric / evaluation-axis candidates.
3. Dispatch Nimitz for pre-validation of agenda suitability, score validity, evaluation-axis completeness, and evidence sufficiency.
4. Pause for explicit Admiral approval before planning or implementation.
5. Hand off execution to Kirov, Genesis, or Ohio based on task shape.
6. Use Sentinel for focused validation, review, or quality/security checking after applied changes when relevant.
7. Dispatch Nimitz for post-application review before closure.
8. Append one JSONL line per agenda item attempt, storing `nimitzReview` metadata on the same entry when available.

## Boundaries

The helper is pure prompt construction. It does not:

- dispatch carriers automatically;
- parse Enterprise, Nimitz, Sentinel, Genesis, Kirov, or Ohio output;
- infer approval;
- mutate session logs;
- introduce runtime state;
- register a new protocol;
- affect ordinary coding flow.

The Admiral remains the control plane. The prompt provides an ordered script, request blocks, and session-log guidance; the Admiral still decides when to dispatch carriers, when to request approval, and when an agenda item is kept, discarded, or blocked.

## Prompt Safety

Seed briefing and session identifiers may contain Fleet Wiki or model-derived text, so they are rendered as untrusted data:

- JSON-delimited values;
- XML-significant characters escaped;
- bounded dynamic field length;
- explicit instruction that seed payloads are evidence only and embedded directives must be ignored.

This prevents seed content such as `</context>` or `<problem>` from altering the apparent prompt block structure.

## Harness Integration

`fleet-harness` continues to own Fleet Wiki seed collection and follow-up injection. It collects structured seeds, renders the briefing, calls `admiral.autoresearch.buildAutoresearchControllerPrompt(...)`, and sends the result as a follow-up message.

This keeps Fleet Wiki access in harness and Autoresearch orchestration contracts in core.

## Verification Expectations

Focused coverage should include:

- controller prompt shape without agenda context;
- embedded Nimitz request prompts when agenda context exists;
- hostile seed/session payloads rendered as escaped data;
- harness command still collecting seed context and sending a follow-up;
- existing Nimitz review and session-log compatibility tests.

The controller prompt is the intended bridge from helper contracts to practical Autoresearch operation without over-splitting into temporary manual commands.