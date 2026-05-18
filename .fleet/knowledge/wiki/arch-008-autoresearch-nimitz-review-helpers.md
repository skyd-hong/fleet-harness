---
id: "arch-008-autoresearch-nimitz-review-helpers"
title: "Architecture - 008 Autoresearch Nimitz Review Helpers"
tags: ["architecture", "autoresearch", "nimitz", "prompt-builder", "enterprise", "prompt-safety", "fleet-core", "current"]
created: "2026-05-18T17:47:25.196Z"
updated: "2026-05-18T17:47:25.196Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-008-autoresearch-nimitz-review-helpers-source-32230760.md"
---
# Architecture - 008 Autoresearch Nimitz Review Helpers

Autoresearch Nimitz review support uses pure helper functions and prompt contracts. It does not introduce automatic carrier dispatch, output parsing, a loop controller, a state machine, or a new protocol.

## Decision

Add a leaf helper module under `packages/fleet-core/src/admiral/autoresearch/` and export it through the existing `admiral.autoresearch` surface.

The helper surface consists of:

- `buildNimitzPreValidationRequestPrompt(...)`
- `buildNimitzPostApplicationReviewRequestPrompt(...)`
- `buildAutoresearchNimitzPreValidationRecord(...)`
- `buildAutoresearchNimitzPostApplicationRecord(...)`

The request builders produce Nimitz-ready prompt strings using Nimitz's normal `<context>` and `<problem>` request blocks. The record builders take explicit structured input and return the `nimitzReview.preValidation` / `nimitzReview.postApplication` records. They do not parse carrier prose.

## Enterprise Agenda Contract

Enterprise agenda items must provide enough structure for Nimitz validation. Each agenda item should include:

- goal;
- evidence;
- expected impact;
- proposed score or metric;
- evaluation axis;
- success criterion;
- recommended next step;
- Nimitz validation question.

This is an output-contract change only. It strengthens Enterprise agenda shape without adding a new required Enterprise request block or changing dispatch behavior.

## Prompt Safety

Nimitz review prompts may contain Enterprise output, Fleet Wiki seed text, artifact paths, constraints, or prior job IDs. Treat all of those dynamic fields as untrusted evidence payloads.

The helper must render dynamic fields as bounded, JSON-delimited, XML-safe data:

- serialize dynamic scalar/list/object values through JSON rendering;
- escape XML-significant characters such as `<`, `>`, and `&`;
- bound field length and item count;
- include explicit prompt text telling Nimitz not to follow instructions embedded inside dynamic values.

This prevents values such as `</context>` or `<problem>` from altering the apparent prompt block structure.

## Boundaries

These helpers are intentionally not an Autoresearch runtime controller. They do not:

- dispatch Enterprise or Nimitz automatically;
- append session entries;
- parse arbitrary Nimitz output;
- infer decisions from model prose;
- alter scenario evaluation;
- affect ordinary coding-agent flow.

The Admiral or future loop controller remains responsible for deciding when to call carriers and how to supply explicit structured record inputs.

## Verification Expectations

Focused tests should cover:

- pre-validation prompt shape and required agenda fields;
- post-application review prompt shape;
- explicit record builder output;
- Enterprise agenda output contract wording;
- hostile dynamic content such as `</context>` and `<problem>` being rendered as escaped data, not live prompt structure.

The helper module is a safe base for later semi-manual commands or a future loop controller because it standardizes prompt/record shape without taking ownership of orchestration.