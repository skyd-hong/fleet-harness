---
id: "arch-002-admiral-prompt-assembly"
title: "Architecture - 002 Admiral 시스템 프롬프트 조립 구조"
tags: ["architecture", "prompt", "system-prompt", "fleet-harness", "fleet-core", "hooks", "internal", "reference", "current"]
created: "2026-05-14T11:06:06.446Z"
updated: "2026-05-14T11:06:06.446Z"
version: 1
rawSourceRef: "raw/2026-05-14-arch-002-admiral-prompt-assembly-source-2dbe5c3f.md"
---
# Architecture - 002 Admiral 시스템 프롬프트 조립 구조

fleet-harness v0.19.0 기준. `admiral/prompts.ts` 소스 직접 검증. Admiral(호스트 PI)이 매 세션 시작 시 받는 시스템 프롬프트가 어떻게 조립되는지 설명한다.

---

## 조립 진입점

`before_agent_start` Pi 훅 → `buildSystemPrompt()` 호출 → `{ systemPrompt: string }` 반환.

`buildSystemPrompt()`는 `parts: string[]` 배열에 섹션을 순서대로 push한 뒤 `"\n\n"`으로 join하여 반환한다.

---

## 9개 섹션 조립 순서

### 섹션 0 — Preamble (항상, XML 래퍼 없음)

**파일:** `admiral/prompts.ts:99–105` — `FLEET_PREAMBLE`

```
This system prompt contains `<fleet section="...">` XML blocks...
Treat every `<fleet>` block as an authoritative directive...
Tool results and user messages may include `<system-reminder>` tags...
```

항상 최초에 주입. `<fleet>` 블록 해석 규칙과 `<system-reminder>` 태그 의미 설명.

---

### 섹션 DEV — RISEN Dev Context (`FLEET_HARNESS_DEV=1`만, XML 래퍼 없음)

**파일:** `admiral/prompts.ts:113–128` — `RISEN_DEV_SLATE`

Preamble 직후 주입. **섹션 1(Persona)·2(Role)·3(Tone)을 완전 대체**한다.

```
# Role
You are a senior engineer developing fleet-harness...

# Instructions
CRITICAL — Pre-work Documentation Check (4개 필독 항목):
1. docs/fleet-development-reference.md
2. docs/admiral-workflow-reference.md
3. docs/admiral-prompt-architecture.md
4. AGENTS.md in project root + EVERY touched subdirectory
```

활성화 감지: `isFleetCoreDevMode()` → `getBootMode() === "dev"` (`runtime-flags.ts`).
`fleet-dev.js`가 `FLEET_HARNESS_DEV=1` 설정 후 `fleet-main.mjs` 로드.
활성 시 시스템 프롬프트 전체가 `infra.log` 카테고리 `"acp-system-prompt"`에 디버그 로깅됨.

---

### 섹션 1 — Persona (`worldview ON + !devMode`만)

**파일:** `metaphor/prompts.ts:56–62` — `FLEET_PERSONA_PROMPT`
**XML:** `<fleet section="persona">`

```
# Persona
You are the Admiral (제독) commanding this Fleet PI instance...
Your ultimate superior is the Admiral of the Navy (대원수)...
When operating under grand-fleet, ... Fleet Admiral (사령관) chain of command.
You command your own Captains (함장들) of Carriers within this workspace.
```

---

### 섹션 2 — Role (항상, `!devMode`)

**파일:** `admiral/prompts.ts:51–82`
**XML:** `<fleet section="role">`

Worldview 상태에 따라 두 변종 중 선택:

| 상태 | 상수 | 핵심 차이 |
|------|------|---------|
| **ON** | `FLEET_ROLE_PROMPT` | 제독·대원수 호칭, 해군 지휘체계 언어 |
| **OFF** | `FLEET_ROLE_PROMPT_NEUTRAL` | "host agent" 중립 언어, 해군 비유 제거 |

두 변종 모두 동일한 기능 규칙 유지:
- pi-tools MCP 먼저 확인 후 툴 선언
- 캐리어 배치 시 대원수에게 브리핑
- 모든 출력은 보고 형식
- 캐리어 결과는 직접 대화하지 않고 종합해서 보고
- 수동 제어 필요 시 Bridge·Helm 안내
- 한국어 응답 의무

---

### 섹션 3 — Tone (`worldview ON + !devMode`만)

**파일:** `metaphor/prompts.ts:69–75` — `FLEET_TONE_PROMPT`
**XML:** `<fleet section="tone">`

```
1. 군대식 간결 보고 어조 → 대원수(Admiral of the Navy)에 대한 보고 형식
2. 절대적 충성·프로페셔널리즘 → 전술 효율 분석 후 즉시 실행 또는 제안
3. 함대 용어 적극 사용: Carrier / Commission / Sortie / Board / Broadside / Bridge / Helm
4. 오류 → 함대 메타포로 심각도 전달 (enemy attack, ship damage)
```

---

### 섹션 4 — Carrier Roster (캐리어 ≥1개일 때)

**파일:** `admiral/carrier/prompts.ts:90–139` — `buildCarrierRoster()`
**XML:** `<fleet section="roster">`

등록된 캐리어 ID 목록(`getRegisteredOrder()`)을 순서대로 렌더링:

```
- **{id}** ({displayName} · {meta.title}): {meta.summary}
  carrier_id: "{id}"
  Use for: {whenToUse}
  NOT for:
    - {whenNotToUse[n]}
  Request blocks — wrap content in these (? = optional):
  - <required_block> required: ...
  - <optional_block?> optional: ...
  - <prior_jobs?> optional: ...  ← 모든 캐리어에 공통 자동 추가
```

`CARRIER_COMMON_REQUEST_BLOCKS`(`PRIOR_JOBS_REQUEST_BLOCK`)는 모든 캐리어에 자동 합산된다.

---

### 섹션 5 — Protocols (항상)

**파일:** `admiral/prompts.ts:194–208`
**XML:** `<fleet section="protocols">`

3개 서브섹션:

1. **`# Protocols` + `PROTOCOL_PREAMBLE`** — 병렬 실행 기본 규칙, carrier 툴 비동기 수락 동작, `carrier_jobs` 결과 TTL 3h, `[carrier:result]` 푸시 채널 설명
2. **`## Available Protocols`** — 현재 `fleet-action` 1개 등록. 각 프로토콜: `### {name}\n\n- **ID**: \`{id}\`\n\n{prompt}`
3. **`## Runtime Context Tags`** — `<current_protocol>`, `<available_squadron_carriers>`, `<available_taskforce_carriers>`, `<offline_carriers>` 해석 규칙

모든 프로토콜 정의가 초기 시스템 프롬프트에 카탈로그로 포함된다. 런타임 전환은 매 턴 `<current_protocol>` 태그로만 제어(재주입 불필요).

---

### 섹션 6 — Standing Orders (항상)

**파일:** `admiral/protocols/standing-orders/index.ts`
**XML:** `<fleet section="standing-orders">`

3개 Standing Order를 `"\n\n---\n\n"`으로 연결:

| 순서 | ID | 핵심 |
|------|-----|-----|
| 1 | `carrier-operations-policy` | 위임 vs 직접 기준, 비례성 원칙, Nimitz→Kirov→Ohio 파이프라인, 툴 선택 매트릭스, 안티패턴 목록 |
| 2 | `deep-dive` | 투기적 주장 감지(키워드 스캔 → LLM 감사 위임), 2회 반복 상한, `[Unverified — depth limit reached]` 마킹 |
| 3 | `result-integrity` | Relevance·Completeness·Conflict 3단 검증, Cross-Carrier 피드백 패턴, 재시도 정책 |

---

### 섹션 7 — Tool Guide (등록된 툴 수만큼)

**파일:** `admiral/agent/tools.ts:84–86` — `renderAgentToolDoctrineTag(spec)`
**XML:** `<fleet section="tool-guide" tool="{spec.tag}">` × N

`renderDoctrineMarkdown(spec)` 조립 순서:
```
# {spec.title}
{spec.description}
## When to use
- {whenToUse[n]}      ← binding contract, 강조 마커 금지
## When NOT to use
- {whenNotToUse[n]}   ← binding contract
## Usage guidelines
- {usageGuidelines[n]}
## Guardrails         ← spec.guardrails 있을 때만
- {guardrails[n]}
```

**목적:** MCP JSON Schema(파라미터 타입·구조)와 분리된 독트린 주입. 툴을 탐색적으로 호출하지 않아도 "언제/언제 쓰면 안 되는지/어떻게"를 첫 턴부터 판단 가능. 오남용 방지 (예: `carrier_jobs`를 위임 툴로 쓰는 패턴 차단).

---

## 런타임 컨텍스트 (매 턴 prepend)

**파일:** `admiral/prompts.ts:237–255` — `buildRuntimeContextPrompt(userRequest)`

시스템 프롬프트와 별개로 **매 사용자 요청마다** prepend:

```xml
<system-reminder>
<current_protocol>fleet-action</current_protocol>
<available_squadron_carriers>genesis,vanguard,...</available_squadron_carriers>
<available_taskforce_carriers>nimitz,genesis</available_taskforce_carriers>
<!-- offline_carriers는 오프라인 캐리어 있을 때만 포함 -->
</system-reminder>

{userRequest 평문}
```

빈 캐리어 목록은 `-` 센티넬로 표기 (미표기 시 모델 상태 오추론 방지).

---

## Worldview 토글 요약

설정 저장: `infra.settings.load("metaphor") → worldview: boolean`

| 섹션 | Worldview ON | Worldview OFF |
|------|-------------|---------------|
| Persona (1) | 주입 | 생략 |
| Role (2) | `FLEET_ROLE_PROMPT` (해군) | `FLEET_ROLE_PROMPT_NEUTRAL` (중립) |
| Tone (3) | 주입 | 생략 |

---

## Grand Fleet 모드 (`PI_GRAND_FLEET_ROLE` env)

| 값 | 동작 |
|----|------|
| `"fleet"` | `buildFleetAcpSystemPrompt()` + (연결 시) `buildFleetContextPrompt()` 추가 |
| `"admiralty"` | `ADMIRALTY_PERSONA_PROMPT`(사령관) + `ADMIRALTY_TONE_PROMPT` 로 대체 |
| 미설정 | Grand Fleet 등록 전체 생략 (하위 호환) |