---
id: "design-004-autoresearch-standing-order-subflow-source"
created: "2026-05-18T16:57:19.787Z"
sourceType: "inline"
title: "Current conversation clarification - autoresearch remains Fleet Action sub-flow"
tags: ["design", "autoresearch", "protocol", "standing-order", "fleet-action", "nimitz", "current"]
contentHash: "ba5c8a6a"
---
Branch context: 019e1ebc-ee97-730d-988c-10ce626db83e. Relevant conversation decisions: The user asked whether self-improvement should become its own protocol or remain separated from normal agent flow. Current protocol infrastructure was verified: getActiveProtocol()/setActiveProtocol() are settings-backed, runtime context injects <current_protocol>, HUD/keybind/settings can expose protocol state, and only fleet-action is currently registered. Nimitz consultation concluded that Autoresearch should not become a separate mutually exclusive Admiral Protocol yet; it should remain an explicit standing order/sub-flow under Fleet Action. The user leaned toward the standing-order sub-flow after Nimitz advice. Promotion criteria discussed: create a separate protocol only if users intentionally enter and remain in research mode across turns, Autoresearch doctrine conflicts with Fleet Action, separate HUD/safety/routing semantics are required, or it becomes a long-running operating mode rather than a per-task/command sub-flow. The user also clarified that ordinary agent work must remain primary and self-improvement must not take over general coding-agent flow.