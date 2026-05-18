---
id: "design-003-autoresearch-score-validation-loop"
title: "Design - 003 Autoresearch Score Validation Loop"
tags: ["design", "autoresearch", "enterprise", "nimitz", "metrics", "self-improvement", "current"]
created: "2026-05-18T16:22:54.980Z"
updated: "2026-05-18T16:22:54.980Z"
version: 1
rawSourceRef: "raw/2026-05-18-design-003-autoresearch-score-validation-loop-source-4e18130d.md"
---
# Design - 003 Autoresearch Score Validation Loop

This note clarifies the intended control flow for Fleet autoresearch after the initial `Enterprise` researcher carrier design.

## Core Clarification

Autoresearch should not be modeled as:

```text
dimension selected first -> agenda generated inside that dimension
```

The intended model is:

```text
agenda discovered first -> score / metric / evaluation axis proposed -> score validity reviewed -> agenda planned/executed
```

The `dimension` or `axis` is therefore not just a routing parameter. It is an evaluation lens for deciding whether an agenda item has actually achieved its goal.

## Carrier Responsibilities

### Enterprise / Researcher

Enterprise proposes:

- improvement agenda candidates;
- the intended outcome for each agenda item;
- score, metric, or evaluation-axis candidates that could measure whether the agenda goal was achieved;
- supporting evidence and expected impact.

Enterprise should not be treated as the final judge of whether its proposed score is valid.

### Nimitz

Nimitz reviews the agenda-score relationship:

- whether the proposed score is a valid proxy for the agenda goal;
- whether the score is too narrow, gameable, or misleading;
- whether another dimension or evaluation axis is needed;
- whether the current evidence is sufficient to proceed;
- whether the agenda should be reframed before planning.

This makes Nimitz the score/evaluation-axis validation reviewer for autoresearch, not merely a late technical-path arbitrator.

### Admiral

Admiral controls the loop:

1. detect the autoresearch request;
2. collect advisory seeds or context when available;
3. dispatch Enterprise for agenda and score proposals;
4. dispatch Nimitz to validate the proposed score/evaluation axis and sufficiency;
5. if Nimitz finds the proposal insufficient, re-dispatch Enterprise with the feedback;
6. if sufficient, proceed to planning or execution.

### Kirov, Genesis, and Ohio

Once the agenda and score/evaluation axis are sufficient:

- Kirov converts complex or cross-module agenda items into an executable plan;
- Ohio executes plan-file driven multi-wave work;
- Genesis handles simpler direct implementation tasks.

## Practical Rule

Do not let a preselected dimension constrain discovery too early. Let Enterprise discover agenda candidates first, then use Nimitz to validate whether the proposed score or evaluation axis can actually prove success.