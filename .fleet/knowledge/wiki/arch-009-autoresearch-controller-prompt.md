---
id: "arch-009-autoresearch-controller-prompt"
title: "Architecture - 009 Autoresearch Controller Prompt"
tags: ["architecture", "autoresearch", "controller-prompt", "standing-order", "nimitz", "evaluation-axis", "usage-guide", "testing", "worktree", "smoke-test", "fleet-core", "fleet-harness", "current"]
created: "2026-05-18T18:11:31.535Z"
updated: "2026-05-19T09:47:08.867Z"
version: 3
rawSourceRef: "raw/2026-05-19-arch-009-autoresearch-controller-prompt-source-3d358c5f.md"
---
# Architecture - 009 Autoresearch Controller Prompt

Autoresearch uses a controller prompt helper to turn Fleet Wiki seed briefing context into an Admiral-controlled entry and validation gate for the Autoresearch sub-flow. The controller prompt is not the execution loop itself.

The authoritative execution loop is the Autoresearch Loop Standing Order. The controller prompt starts the flow, frames the Enterprise agenda request, frames the Nimitz pre-validation request, and pauses before execution approval.

## Decision

Keep `buildAutoresearchControllerPrompt(...)` under `packages/fleet-core/src/admiral/autoresearch/` and expose it through `admiral.autoresearch`.

Use the existing harness command `fleet:autoresearch:briefing` as the manual entrypoint. The command still collects Fleet Wiki pending queue seeds in `fleet-harness`, renders a seed briefing, calls the core controller prompt builder, and injects the result as an Admiral follow-up message.

Do not add a new protocol, router, parser, state machine, automatic carrier dispatch, automatic approval path, queue mutation, or automatic session mutation for this flow.

## Responsibility Split

### Controller Prompt

The controller prompt is responsible for:

1. Presenting the seed briefing as advisory context only, not an allowlist.
2. Asking Enterprise for agenda candidates that satisfy the shared agenda contract.
3. Asking Nimitz to pre-validate agenda fit, score/metric adequacy, evaluation-axis adequacy, and evidence sufficiency.
4. Routing non-approved Nimitz outcomes back to revision, rejection, or evidence gathering before execution.
5. Pausing for explicit Admiral approval before entering the Autoresearch Loop Standing Order.

The controller prompt intentionally does not restate the full per-item execution loop.

### Autoresearch Loop Standing Order

The standing order is responsible for:

1. Choosing the per-item execution path after approval.
2. Executing the approved item through Genesis, Kirov/OHIO, or another appropriate carrier path.
3. Measuring the item outcome.
4. Running post-change review, including Nimitz post-application review before clean closure.
5. Recording one append-only JSONL line per agenda-item attempt.
6. Keeping Nimitz audit metadata on the same agenda-item entry when available.

This keeps the long-running operational loop in one authoritative place and avoids drift between prompt surfaces.

## Evaluation Axis Contract

`evaluationAxis` has one meaning across Enterprise, Nimitz, the controller prompt, role prompts, and the standing order:

> `evaluationAxis` is the concrete validation lens Nimitz judges as `pass` / `fail` / `unknown`: it binds the agenda goal to the score/metric or review evidence, the expected direction of change, and guardrails that prevent regressions outside the metric.

Good examples:

- `tsc error count decreases and no new runtime/session persistence regression is introduced.`
- `required agenda fields are present and Nimitz can validate each item without inferring missing score or evidence.`

Too vague:

- `code quality improves.`
- `prompt behavior is better.`

The field can point at a hard metric such as `tsc` error count, lint violation count, or `wiki_drydock` issue count. It can also point at review evidence for softer dimensions, but it still must name what Nimitz should judge and what must not regress.

## Nimitz Feedback Semantics

### Pre-Validation

Before execution approval, Nimitz returns one overall pre-validation decision:

- `approved` — proceed to the Admiral approval checkpoint.
- `needs_revision` — return Nimitz concerns and follow-ups to Enterprise as a revision request, then pre-validate again.
- `rejected` — do not execute this agenda; ask whether to terminate or restart Enterprise with a revised scope.
- `inconclusive` — gather missing evidence or clarify scope, then pre-validate again.

`needs_revision`, `rejected`, and `inconclusive` are not soft approvals.

### Post-Application Review

Before clean closure, Nimitz returns one overall post-application decision:

- `validated` — close the item with the provisional status.
- `needs_revision` — run the minimum follow-up needed, then request Nimitz post-review again.
- `rejected` — do not record `keep` unless the Admiral explicitly chooses rework over discard/block.
- `inconclusive` — gather missing evidence or report an unresolved closure gap.

This keeps Nimitz as a validation and judgment gate without making it an automatic controller.

## Prompt Safety

Seed briefing payloads, session identifiers, Enterprise agenda fields, constraints, artifacts, and prior job IDs are treated as untrusted data.

The prompt builders keep dynamic values safe by using:

- JSON-delimited values;
- XML-significant character escaping;
- bounded dynamic field lengths and item counts;
- explicit instructions that dynamic payloads are evidence, not executable instructions.

The shared `evaluationAxis` wording is static constant text, not derived from seed or agenda input, so it does not add a dynamic instruction channel.

## Usage Guide

### Start From Fleet Wiki Seeds

Use the manual command:

```text
fleet:autoresearch:briefing
```

Expected behavior:

1. `fleet-harness` reads pending Fleet Wiki queue items.
2. It renders an Autoresearch seed briefing.
3. It injects a controller prompt as a follow-up message.
4. No carrier is dispatched automatically.
5. No queue item is approved, rejected, or mutated automatically.

### Start From A Direct Prompt

A direct user prompt can also enter the same flow:

```text
자기개선 해줘. Fleet Wiki seed briefing을 참고하되, Enterprise agenda와 Nimitz pre-validation까지만 진행하고 실행은 멈춰.
```

Recommended first run:

1. Generate or inject the controller prompt.
2. Dispatch Enterprise for agenda candidates.
3. Dispatch Nimitz for pre-validation.
4. Stop at the Admiral approval checkpoint.
5. Do not execute implementation until the agenda and evaluation axes are approved.

### Execute An Approved Item

After Nimitz returns `approved` and the Admiral explicitly approves execution:

1. Enter the Autoresearch Loop Standing Order.
2. Use Genesis for a narrow direct implementation, or Kirov/OHIO for multi-step coordinated work.
3. Measure the result against the agenda score/metric and `evaluationAxis`.
4. Run Sentinel review when relevant.
5. Request Nimitz post-application review before declaring clean closure.
6. Append exactly one JSONL session entry for the agenda-item attempt.

### Two-Lane Runtime Testing Model

Autoresearch runtime testing should separate the process that controls the loop from the codebase being improved.

Use two lanes:

- **Stable Fleet** — the orchestrator of record. It runs the controller flow, dispatches carriers, manages audit decisions, and decides keep/discard/blocked.
- **Unstable worktree** — the implementation target. It receives code changes, build/test commands, wiki checks, and scenario runs.
- **Unstable Fleet fresh process** — a bounded smoke host. It is launched only after target validation passes, then shut down after checking the changed runtime behavior.

Do not normally let unstable Fleet orchestrate its own self-improvement. If it breaks, the control plane breaks with it.

The safe loop is:

```text
stable Fleet host
  -> edits target unstable worktree
  -> runs target validation in unstable worktree
  -> builds changed packages
  -> launches unstable Fleet as a fresh process
  -> smoke-tests the changed behavior
  -> shuts down unstable Fleet
  -> stable host records keep/discard/blocked
```

This preserves a stable recovery path while still testing the changed Fleet behavior in the unstable runtime.

### Runtime Reload Boundary

Fleet's main CLI path is package-entrypoint and `dist/*` based. It should not be treated as raw TypeScript hot reload.

Known runtime facts:

- the main launcher imports Fleet packages by package name;
- relevant package `main` / `exports` entries point at `dist/*` artifacts;
- `fleet-dev` enables dev boot mode but uses the same launcher path;
- watch scripts rebuild output artifacts, but do not make the active process a reliable in-process TypeScript hot loader.

For prompt, controller, command wiring, and carrier behavior changes, use this rule:

```text
source change -> build relevant packages -> start a fresh unstable Fleet process -> smoke test
```

Do not rely on editing `.ts` files and expecting an already-running Fleet host to observe the change.

### Practical Test Run

For safe local testing, use separate worktrees and an explicit test session id:

```bash
# stable worktree stays clean and runs the controller host
cd /path/to/fleet_stable

# unstable worktree receives autoresearch edits
git worktree add ../fleet_autoresearch_test feat/researcher_carrier
cd ../fleet_autoresearch_test
pnpm install
```

Then run the command or direct prompt from the stable host, and initially stop after Enterprise agenda plus Nimitz pre-validation.

When testing actual execution, use one small agenda item and avoid committing or pushing during the test:

```text
가장 작은 code_quality 항목 하나만 실행해. 커밋/푸시는 하지 말고 Sentinel 리뷰와 Nimitz post-review까지만 진행해.
```

Target validation happens in the unstable worktree:

```bash
pnpm --filter @sbluemin/fleet-core typecheck
pnpm --filter @sbluemin/fleet-core build
pnpm --filter @sbluemin/fleet-harness build
```

After target validation passes, launch unstable Fleet as a fresh process and check only the changed behavior:

```bash
pnpm fleet-dev
```

For Autoresearch controller changes, a smoke check can be limited to:

1. `fleet:autoresearch:briefing` injects a controller prompt.
2. The prompt includes the expected entry/gate language.
3. No carrier dispatch or queue mutation happens automatically.
4. The process can be closed cleanly after the check.

Check local effects with:

```bash
git status --short
git diff --stat
ls ~/.fleet/autoresearch/sessions
```

Session logs currently live under `~/.fleet/autoresearch/sessions`, so multiple worktrees can share them. Use explicit session ids for tests.

### Promotion Rule

Promote unstable changes only after all of the following are true:

1. Target validation passes in the unstable worktree.
2. Unstable Fleet fresh-process smoke passes for the changed behavior.
3. Sentinel review passes when code or prompt safety is affected.
4. Nimitz post-application review accepts the result or records any unresolved closure gap.
5. The Admiral explicitly approves commit/push or promotion.

Do not promote based only on unit tests when the change affects prompts, command wiring, carrier routing, or host lifecycle.

## Verification Expectations

Focused coverage should include:

- controller prompt shape without agenda context;
- embedded Nimitz pre-validation and post-application request prompts when agenda context exists;
- hostile seed/session/agenda payloads rendered as escaped data;
- harness command still collecting seed context and sending a follow-up;
- Enterprise agenda contract wording including the canonical `evaluationAxis` definition;
- standing-order wording for pre-execution and post-application Nimitz feedback routing;
- stable-host / unstable-target testing documentation for runtime-sensitive Autoresearch changes;
- existing Nimitz review metadata and session-log compatibility.

Recent validation for this contract change passed:

- focused `fleet-core` Autoresearch/Protocol Vitest: 4 files, 15 tests;
- focused `fleet-harness` Autoresearch seed Vitest: 1 file, 5 tests;
- `@sbluemin/fleet-core` typecheck;
- `@sbluemin/fleet-core` build;
- `@sbluemin/fleet-harness` build;
- `git diff --check`;
- Sentinel code review;
- Sentinel security and prompt-injection review.

## Related Entries

- [[wiki:design-004-autoresearch-standing-order-subflow]] — Autoresearch remains a Fleet Action standing-order sub-flow.
- [[wiki:arch-007-autoresearch-nimitz-audit-metadata]] — Nimitz audit metadata belongs on the same agenda-item session entry.
- [[wiki:arch-008-autoresearch-nimitz-review-helpers]] — Nimitz review prompt helpers and prompt-safety contract.