---
id: "arch-003-carrier-prompt-structure"
title: "Architecture - 003 캐리어 시스템 프롬프트 구조 및 페르소나 격리"
tags: ["architecture", "carrier", "prompt", "persona", "fleet-core", "internal", "reference", "current"]
created: "2026-05-14T12:26:29.968Z"
updated: "2026-05-14T12:26:29.968Z"
version: 1
rawSourceRef: "raw/2026-05-14-arch-003-carrier-prompt-structure-source-e312470e.md"
---
# Architecture - 003 캐리어 시스템 프롬프트 구조 및 페르소나 격리

fleet-harness v0.19.0 기준. Admiral의 9섹션 시스템 프롬프트(arch-002)와 쌍을 이루는 **캐리어(서브에이전트) 측 프롬프트 아키텍처**.

---

## 핵심 대비

| | Admiral | 캐리어 (Ohio 등) |
|--|--------|----------------|
| 섹션 수 | 9개 | 5개 |
| 내용 | 전략·오케스트레이션 독트린, 함대 전체 가시성 | 임무 스코프·행동 계약·출력 형식만 |
| 알고 있는 것 | 모든 캐리어, 프로토콜, Standing Orders, 툴 독트린 | 자신의 정체성·권한·원칙·출력 형식 + carrier_jobs 사용법 |
| MCP 툴 | carrier_dispatch, carrier_squadron, carrier_taskforce, carrier_jobs, wiki_* … | **carrier_jobs 단 하나** |

---

## buildCarrierSystemPrompt() — 5개 섹션

**파일:** `admiral/carrier/prompts.ts:61–84`

`parts[]` 배열을 `"\n\n"`으로 join.

### 섹션 0 — CARRIER_FLEET_BACKGROUND (항상, 래퍼 없음)

```
You are an autonomous agent (Carrier) operating within a coordinated
multi-agent Fleet system. The Admiral, your superior, dispatches specialized
tasks to you and synthesizes your output for the user. Below is your identity,
operational permissions, behavioral principles, and required output format.
Your assigned task arrives in the user message channel below.
```

### 섹션 1 — `<your_identity>`

```xml
<your_identity>
{meta.title}
{meta.summary}
</your_identity>
```

### 섹션 2 — `<your_permissions>`

```xml
<your_permissions>
- {permissions[0]}
- {permissions[1]}
...
</your_permissions>
```

### 섹션 3 — `<your_principles>`

```xml
<your_principles>
- {principles[0]}  ← 항상 CARRIER_JOBS_SELF_CALL_HINT
- {principles[1]}
...
</your_principles>
```

**모든 캐리어 `principles[0]`은 `CARRIER_JOBS_SELF_CALL_HINT` 동일:**
```
When the Admiral passes prior `job_id` references in <prior_jobs>, use the
`carrier_jobs` tool (available via your MCP server) to self-fetch results.
Full lookup: carrier_jobs(action:"result", format:"full", job_id:"<id>").
If archive content has expired (full_invalidated is true), fall back to
carrier_jobs(action:"result", format:"summary", job_id:"<id>").
```

### 섹션 4 — `<output_format>`

```xml
<output_format>
{meta.outputFormat}
</output_format>
```

---

## ACP 세션 주입 경로

캐리어 시스템 프롬프트는 **출격 시 단 1회** 빌드되어 전달. 매 턴 갱신 없음.

```
carrier/tool-spec.ts:332
  executeWithPool({ connectSystemPrompt: buildCarrierSystemPrompt(carrierMetadata) })
    ↓
executor-engine.ts:286
  buildConnectOptions(..., opts.connectSystemPrompt)
    ↓
executor-engine.ts:700-723
  opts.systemPrompt = systemPrompt → client.connect(connectOpts)
    ↓
프로바이더별 전달:
  Claude      → _meta.systemPrompt.append (session/new + session/load)
  Codex (ACP) → -c developer_instructions="..." spawn arg
  Codex (App) → developerInstructions field
  Gemini/OC   → firstPromptPending prefix 주입
```

---

## 캐리어가 받지 않는 것

- Fleet 서문 (FLEET_PREAMBLE)
- Persona / Role / Tone 섹션
- Carrier Roster (다른 캐리어 목록)
- Protocols 카탈로그 (fleet-action 7단계)
- Standing Orders
- Tool Guide (carrier_dispatch, wiki_* 등 독트린)
- 런타임 컨텍스트 태그 (`<current_protocol>` 등)

---

## 3개 페르소나 비교

### Ohio — Captain · Multi-Wave Strike Execution

**권한 강도: 최고 구속**
```
- MUST consult plan_file as authoritative execution contract
- MUST NOT silently re-plan, skip steps, invent workflow paths
- On blockers: MUST report back, NEVER fabricate workarounds
```

**원칙 핵심:**
- `.fleet/plans/*.md` 경로만 허용; 잘못된 경로 → 즉시 보고, 재방향 요청
- 웨이브 선언 순서대로 실행; QA 체크포인트 보존
- 설계 결정 필요 시 → Kirov/Nimitz 에스컬레이션

**출력 계약:**
```
[필수] Wave(s) executed / Changes / QA results
[해당 시] Deviations / Blockers / Remaining waves
```

---

### Genesis — Captain · Chief Engineer

**권한 강도: 경계 내 자율**
```
- Owns implementation details ONLY within Admiral-defined design boundaries
- MUST NOT substitute autonomous design judgment for Admiral's explicit decisions
- Interface names, directory structure, public surface shape → BINDING contracts
```

**원칙 핵심:**
- 대안이 더 나아 보여도 지시대로 먼저 완료 → 대안은 follow-up 제안으로만
- 모호성 → 자율 선택 금지, 보고 후 명확화 요청
- 구조 누락 시 Kirov 에스컬레이션; 아키텍처 분쟁 시 Nimitz

**출력 계약:**
```
[필수] Changes / Testing / Instruction compliance (설계 결정 대체 없었음 명시)
[해당 시] Design decisions / Alternative suggestions / Remaining
```

---

### Vanguard — Captain · Scout Specialist

**권한 강도: 절대 읽기 전용**
```
CRITICAL: Strictly read-only. NEVER modify files, write code,
or execute mutating commands under any circumstances.
```

**원칙 핵심:**
- 항상 절대 파일 경로 + 라인 번호로 보고
- follow-up 액션 절대 제안 금지 (라우팅은 Admiral 몫)

**출력 계약:**
```
[필수] Thoroughness (quick/medium/thorough) / Findings (절대 경로 + 라인)
[해당 시] Key observations (3-5 팩트, 추천·추론 없음)
```

---

## 제약 메커니즘: 프롬프트 독트린 (기술적 샌드박스 아님)

Vanguard의 "CRITICAL: read-only"는 **LLM 페르소나 원칙**이지, 기술적 접근 차단이 아닙니다.

Vanguard가 Codex로 스폰되면 Codex는 파일 쓰기 툴을 가지고 있습니다. 쓰지 않는 이유는 시스템 프롬프트가 금지하기 때문입니다. **준수 여부는 모델 품질에 의존**합니다.

Ohio의 "plan_file 계약 준수"도 같은 구조입니다 — 기술적 강제가 아닌 강력한 원칙 주입.

---

## 공통 요청 블록 자동 추가

`CARRIER_COMMON_REQUEST_BLOCKS`가 모든 캐리어 로스터 렌더링에 자동 합산:

```
- <prior_jobs?> optional: Prior finalized carrier job IDs for context lookup.
  Fetch with carrier_jobs(action:"result", format:"full", job_id:...);
  use format:"summary" if archive content has expired.
```

이것이 Admiral 로스터에서 모든 캐리어 하단에 `<prior_jobs?>` 블록이 나타나는 이유.

---

## 설계 의도

Admiral(9섹션, 전략·오케스트레이션)과 캐리어(5섹션, 임무 스코프)의 정보 격리는 의도적입니다.

- 캐리어가 `carrier_dispatch`를 알면 → 다른 캐리어를 무단 출격 가능
- 캐리어가 Roster를 알면 → 다른 캐리어에 의존하거나 책임 전가 가능
- 캐리어가 Protocols를 알면 → fleet-action 7단계를 자체 수행하려 할 수 있음

**"나는 누구이고, 무엇을 해야 하며, 어떻게 보고하는가"** 만 아는 캐리어가, **함대 전체를 어떻게 운영하는가**를 아는 Admiral과 협력하는 구조입니다.