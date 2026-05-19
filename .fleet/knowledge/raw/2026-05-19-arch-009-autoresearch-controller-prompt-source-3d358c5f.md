---
id: "arch-009-autoresearch-controller-prompt-source"
created: "2026-05-19T09:47:08.867Z"
sourceType: "inline"
title: "Stable-host / unstable-target Autoresearch testing model discussion"
tags: ["architecture", "autoresearch", "controller-prompt", "standing-order", "nimitz", "evaluation-axis", "usage-guide", "testing", "worktree", "smoke-test", "fleet-core", "fleet-harness", "current"]
contentHash: "3d358c5f"
---
Branch 019e1ebc-ee97-730d-988c-10ce626db83e / feat/researcher_carrier. User raised a dilemma: testing Autoresearch has a stable Fleet version before self-improvement and an unstable Fleet version being improved. If unstable orchestrates itself it may break its own runtime; if stable targets unstable, the user worried changed behavior may not be tested. Nimitz recommended a two-lane strategy: stable Fleet is the orchestrator of record; unstable worktree is the target under test; unstable host is launched only for bounded smoke runs after target validation passes; promotion requires build/test/smoke/Nimitz post-review/user approval. Vanguard confirmed runtime facts: Fleet CLI loads package entrypoints from dist artifacts, not raw TypeScript; fleet-dev only flips FLEET_HARNESS_DEV and uses the same launcher; source changes require rebuilding the relevant package and starting a fresh process to exercise runtime-critical prompt/controller changes; do not rely on TypeScript hot reload. User accepted this strategy as acceptable.