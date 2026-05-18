---
id: "design-004-autoresearch-standing-order-subflow"
title: "Design - 004 Autoresearch Standing Order Sub-flow"
tags: ["design", "autoresearch", "protocol", "standing-order", "fleet-action", "nimitz", "current"]
created: "2026-05-18T16:57:19.787Z"
updated: "2026-05-18T16:57:19.787Z"
version: 1
rawSourceRef: "raw/2026-05-18-design-004-autoresearch-standing-order-subflow-source-ba5c8a6a.md"
---
# Design - 004 Autoresearch Standing Order Sub-flow

Autoresearch remains an explicit sub-flow under Fleet Action, not a separate active Admiral Protocol.

## Decision

Do not register `autoresearch` as a new `AdmiralProtocol` yet. Keep it as a standing order / sub-flow triggered only by explicit self-improvement intent or manual autoresearch commands.

## Rationale

A protocol is a mutually exclusive operating mode. Making Autoresearch a protocol too early would risk ordinary coding requests being interpreted through self-improvement doctrine. General coding-agent flow must remain primary, while Autoresearch stays opt-in and bounded.

The current implementation need is not a new mode switch. It is a controlled sub-flow inside Fleet Action: collect candidate seeds, ask Enterprise / Researcher for agenda and score candidates, ask Nimitz to validate score and evaluation-axis suitability, then let Admiral decide whether to loop or proceed to execution planning.

## Existing Protocol Infrastructure

Fleet already has protocol infrastructure that can support future protocol expansion:

- `getActiveProtocol()` / `setActiveProtocol()` are backed by settings.
- The runtime prompt injects the active protocol through `<current_protocol>`.
- HUD, keybind, and settings surfaces can expose or switch protocols.
- Only `fleet-action` is currently registered.

Because this infrastructure already exists, Autoresearch does not need to overload protocol state just to coordinate a self-improvement task.

## Autoresearch State

Track Autoresearch progress as session / agenda metadata rather than active protocol state. The active protocol remains `fleet-action`; the Autoresearch sub-flow can carry its own agenda, seed, evidence, score, validation, and loop state.

## Promotion Criteria

Promote Autoresearch to a separate protocol only if one or more of these conditions becomes true:

- Users intentionally enter and remain in a research mode across multiple turns.
- Autoresearch doctrine conflicts with Fleet Action enough that prompt routing or phase rules diverge.
- Separate HUD, safety, or routing semantics are required.
- It becomes a long-running operating mode rather than a per-task or command-triggered sub-flow.

## Current Boundary

Ordinary requests continue through Fleet Action. Explicit self-improvement intent and manual autoresearch commands may enter the Autoresearch sub-flow. Enterprise / Researcher seed expansion, score briefing, Nimitz validation, and Kirov / Genesis / Ohio execution handoff are sub-flow components, not protocol catalog entries.