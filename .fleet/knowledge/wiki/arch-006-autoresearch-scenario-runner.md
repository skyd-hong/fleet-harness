---
id: "arch-006-autoresearch-scenario-runner"
title: "Architecture - 006 autoresearch_run_scenario 툴 및 시나리오 평가 엔진"
tags: ["architecture", "autoresearch", "scenario", "mcp-tool", "fleet-core", "internal", "reference", "current"]
created: "2026-05-18T11:08:10.892Z"
updated: "2026-05-18T11:08:10.892Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-006-autoresearch-scenario-runner-source-c87208a7.md"
---
# Architecture - 006 autoresearch_run_scenario 툴 및 시나리오 평가 엔진

`feat/researcher_carrier` 브랜치, 커밋 `34d5197`. soft metric을 구조화된 하드 체크로 전환하는 시나리오 평가 엔진.

---

## 설계 원칙

- **runScenario()는 순수 함수** — 파일 I/O 없음, 외부 API 없음. 시나리오 + 세션 엔트리 + 출력 텍스트를 받아 즉시 결과 반환.
- **5가지 체크 타입** — 메트릭·출력 스키마·정규식·상태 체크를 조합해 대부분의 soft metric을 hard하게 표현 가능.
- **tool_invoked, llm_judge는 Phase 2** — Pi 세션 데이터 접근 또는 Task Force 디스패치 필요.

---

## 타입 구조 (`autoresearch/scenario.ts`)

```typescript
type CheckType = "metric_improved" | "metric_threshold" | "output_schema" | "regex" | "status"

interface ScenarioCheck {
  type: CheckType
  [key: string]: unknown  // 타입별 추가 필드
}

interface ScenarioDefinition {
  id: string
  dimension: AutoresearchDimension
  description: string
  checks: ScenarioCheck[]
}

interface CheckResult {
  check: ScenarioCheck
  passed: boolean
  reason?: string
}

interface ScenarioResult {
  scenarioId: string
  passed: boolean       // ALL checks 통과 시에만 true
  checkResults: CheckResult[]
  timestamp: string     // ISO-8601
}
```

---

## 체크 타입별 판정 로직

| 타입 | 추가 필드 | 판정 기준 |
|------|----------|---------|
| `metric_improved` | 없음 | `metricAfter < metricBefore` (낮을수록 좋음) |
| `metric_threshold` | `threshold: number` | `metricAfter <= threshold` |
| `output_schema` | `required_sections: string[]` | outputText에 모든 섹션이 substring으로 존재 |
| `regex` | `pattern: string` | `new RegExp(pattern).test(outputText)` |
| `status` | `expected: AutoresearchEntryStatus` | `entry.status === expected` |

모두 undefined/타입 오류 시 FAIL + reason 문자열 반환.

---

## 시나리오 파일 위치 및 예시

**저장 위치:** `.fleet/autoresearch/scenarios/{id}.json`

```json
{
  "id": "code-quality-tsc-baseline",
  "dimension": "code_quality",
  "description": "TypeScript 에러 수가 baseline 대비 개선됐는가",
  "checks": [
    { "type": "metric_improved" },
    { "type": "metric_threshold", "threshold": 0 },
    { "type": "status", "expected": "keep" }
  ]
}
```

**CRUD 함수:**
- `loadScenario(scenarioId)` — ENOENT 시 명시적 Error throw
- `saveScenario(scenario)` — `ensureAutoresearchDirs()` 후 JSON.stringify(indent 2) 저장

---

## autoresearch_run_scenario MCP 툴

**파일:** `autoresearch/tool-spec.ts` · `buildAutoresearchRunScenarioToolSpec(): AgentToolSpec`

**파라미터 (TypeBox):**
```
scenario_id   string    required  — .fleet/autoresearch/scenarios/ 내 시나리오 ID
session_id    string?   optional  — 평가할 세션 로그 (기본값: "default")
output_text   string?   optional  — output_schema/regex 체크용 캐리어 출력 텍스트
```

**execute() 흐름:**
```
loadScenario(scenario_id)
  → readSessionEntries(session_id ?? "default")
  → entries가 비어있으면 passed=false (synthetic fallback)
  → latestEntry = entries[entries.length - 1]
  → runScenario(scenario, latestEntry, output_text)
  → ScenarioResult 반환
```

---

## 툴 등록 경로

```
autoresearch/tool-spec.ts
  buildAutoresearchRunScenarioToolSpec()
    ↓
admiral/agent/tools.ts
  buildDefaultToolSpecs() → specs.push(...)
    ↓
ensureDefaultToolsRegistered() (lazy, 최초 접근 시)
    ↓
getAllAgentTools() → fleet-harness registerFleetPiTools()
    ↓
Admiral 시스템 프롬프트 Tool Guide에 포함
```

**import 경로:** `../autoresearch/tool-spec.js` (tools.ts는 `admiral/agent/`에 위치)

---

## Phase 2 (미구현)

- `tool_invoked` — Pi 세션 툴 호출 로그 접근 필요
- `llm_judge` — carrier_taskforce 디스패치 필요 (execute() 내 async 확장)
- ScenarioResult 파일 영속화
- 시나리오 목록 조회 엔드포인트
- `EXECUTOR_MCP_TOOL_IDS`에 추가 (서브에이전트 접근)