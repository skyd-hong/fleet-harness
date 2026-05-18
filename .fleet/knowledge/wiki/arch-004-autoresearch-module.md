---
id: "arch-004-autoresearch-module"
title: "Architecture - 004 admiral.autoresearch 모듈 및 자기개선 트리거 구현"
tags: ["architecture", "autoresearch", "enterprise", "fleet-core", "internal", "reference", "current"]
created: "2026-05-18T10:40:47.367Z"
updated: "2026-05-18T10:40:47.367Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-004-autoresearch-module-source-00deab8a.md"
---
# Architecture - 004 admiral.autoresearch 모듈 및 자기개선 트리거 구현

`feat/researcher_carrier` 브랜치 구현 기록. 커밋 `054b4dd`(Enterprise 캐리어) + `1829e1c`(autoresearch 인프라).

design-001/002가 설계 구상을 담는다면, 이 엔트리는 **실제 구현 상세**를 담는다.

---

## Enterprise 캐리어 (054b4dd)

**파일:** `packages/fleet-core/src/admiral/carrier/personas/enterprise.ts` (신규)
`packages/fleet-core/src/admiral/carrier/personas/index.ts` (수정)

| 항목 | 값 |
|------|-----|
| slot | 9 |
| id | `enterprise` |
| cli | `claude` |
| defaultModel | `sonnet` |
| defaultEffort | `high` |
| category | `strategy` |
| title | Captain · Chief Research Officer |

**requestBlocks:**
```
<dimension>  required  — code_quality | prompt_quality | carrier_behavior | all
<scope?>     optional  — 분석 범위
<depth?>     optional  — quick | medium | thorough (기본: medium)
<context?>   optional  — 이전 세션 결과 또는 개선 방향 힌트
```

**핵심 원칙:**
- `evidence first` — 모든 어젠다 항목은 파일 경로·에러 수·행동 패턴으로 증거 제시
- 하드 메트릭 우선 (tsc 에러, biome 위반, drydock issue_count)
- ≤5 항목 엄격 제한
- 각 항목: `Problem + Evidence + Impact + Next carrier + Success criterion`
- Nimitz/Kirov 역할 흡수 금지 — 어젠다 정의에서 멈춤

---

## 자기개선 트리거 (1829e1c)

**파일:** `packages/fleet-core/src/admiral/prompts.ts`

`FLEET_ROLE_PROMPT` (worldview ON) — line 59에 추가:
```
When the Admiral of the Navy (대원수)'s request contains the keyword "자기개선",
interpret it as a request to launch the autoresearch loop; briefly confirm the
target dimension (code quality / prompt quality / carrier behavior / all) with
the Admiral of the Navy (대원수) and prepare to dispatch the Enterprise carrier
(Chief Research Officer).
```

`FLEET_ROLE_PROMPT_NEUTRAL` (worldview OFF) — line 79에 미러:
동일 내용, "Admiral of the Navy (대원수)" → "user", "Captain-led Carrier" → "sub-agent (carrier)" 치환. `자기개선` 키워드는 한국어 그대로 유지.

---

## admiral.autoresearch 모듈 (1829e1c)

**위치:** `packages/fleet-core/src/admiral/autoresearch/`

### types.ts

```typescript
type AutoresearchDimension = "code_quality" | "prompt_quality" | "carrier_behavior" | "all"
type AutoresearchEntryStatus = "keep" | "discard" | "crash" | "blocked" | "pending"

interface AutoresearchSessionEntry {
  id: string
  timestamp: string          // ISO-8601 UTC
  dimension: AutoresearchDimension
  agendaItemId: string
  description: string
  status: AutoresearchEntryStatus
  evidence?: string
  metricBefore?: number
  metricAfter?: number
  metricUnit?: string
  successCriterion?: string
  carrierJobIds?: string[]
  notes?: string
}

interface AutoresearchConfig {
  maxIterations?: number
  dimension?: AutoresearchDimension
  consensusThreshold?: number   // default: 2 (out of 3 Task Force backends)
  pauseAfterAgenda?: boolean    // Mode 1: stop after agenda, don't auto-execute
}
```

### paths.ts

`getFleetDataDir()` (`../../infra/data-dir/paths.js`)를 조합해 경로 반환. I/O 없음.

| 함수 | 반환 |
|------|------|
| `getAutoresearchDir()` | `~/.fleet/autoresearch/` |
| `getSessionsDir()` | `~/.fleet/autoresearch/sessions/` |
| `getSessionPath(sessionId)` | `~/.fleet/autoresearch/sessions/{id}.jsonl` |
| `getScenariosDir()` | `~/.fleet/autoresearch/scenarios/` |
| `getTracesDir()` | `~/.fleet/autoresearch/traces/` |
| `getConfigPath()` | `~/.fleet/autoresearch/config.json` |

### store.ts

`node:fs/promises` 기반. ENOENT 안전.

| 함수 | 동작 |
|------|------|
| `ensureAutoresearchDirs()` | autoresearch, sessions, scenarios, traces 디렉토리 `mkdir -p` |
| `appendSessionEntry(sessionId, entry)` | `ensureAutoresearchDirs()` → JSONL appendFile (한 줄 = 한 항목) |
| `readSessionEntries(sessionId)` | JSONL 읽기·파싱; 파일 없으면 `[]` 반환 |
| `readConfig()` | config.json 읽기; 파일 없으면 `{}` 반환 |
| `writeConfig(config)` | `ensureAutoresearchDirs()` → JSON.stringify(indent 2) writeFile |

ENOENT 감지: `(err as NodeJS.ErrnoException).code === "ENOENT"` 패턴 사용 (다른 I/O 오류 은폐 방지).

### index.ts (barrel)

```typescript
export * from "./types.js";
export * from "./paths.js";
export * from "./store.js";
```

---

## Facade 연결

**파일:** `packages/fleet-core/src/admiral/index.ts`

```typescript
import * as autoresearch from "./autoresearch/index.js";  // agent 다음, carrier 앞 (알파벳 순)

export const admiral = {
  agent,
  autoresearch,   // ← 추가됨
  carrier,
  ...
};
```

**Facade-First Export Rule 준수:** 루트 배럴(`src/index.ts`)에 `export *` 없음. `admiral.autoresearch.*`로만 접근.

---

## 스토리지 레이아웃

```
~/.fleet/autoresearch/
  sessions/{sessionId}.jsonl    ← append-only 실험 이력
  scenarios/{id}.json           ← 테스트 시나리오 (미래)
  traces/{id}.json              ← 골든 트레이스 (미래)
  config.json                   ← AutoresearchConfig
```

---

## 이 구현에 포함되지 않은 것 (후속 계획)

- Admiral 루프 반복 실행 로직 (어젠다 item → Nimitz→Kirov→Ohio 사이클)
- `maxIterations` 종료 조건 강제
- MCP 툴 노출 (autoresearch MCP 서피스)
- 테스트 시나리오 실행기
- Enterprise 캐리어 ↔ autoresearch store 통합