---
id: "arch-005-autoresearch-loop-procedure"
title: "Architecture - 005 Autoresearch Loop 실행 절차 및 종료 조건"
tags: ["architecture", "autoresearch", "standing-order", "loop", "fleet-core", "internal", "reference", "current"]
created: "2026-05-18T10:52:55.674Z"
updated: "2026-05-18T10:52:55.674Z"
version: 1
rawSourceRef: "raw/2026-05-18-arch-005-autoresearch-loop-procedure-source-121463f9.md"
---
# Architecture - 005 Autoresearch Loop 실행 절차 및 종료 조건

`feat/researcher_carrier` 브랜치. 커밋 `d78a990`(Autoresearch Loop Standing Order) + `009c2e0`(maxIterations 유틸리티).

arch-004가 인프라(모듈·경로·스토어)를 다룬다면, 이 엔트리는 **Admiral이 루프를 실제로 어떻게 실행하는지**의 절차를 담는다.

---

## Standing Order vs FLEET_ROLE_PROMPT

| | FLEET_ROLE_PROMPT | Standing Order |
|--|-------------------|----------------|
| 역할 | 정체성 + 기본 행동 규칙 | 상황별 실행 절차 |
| 범위 | "당신은 누구인가" | "이런 상황에선 이렇게 하라" |
| 자기개선 관련 | "자기개선" 키워드 감지 → Enterprise 출격 트리거 | Enterprise 어젠다 수령 후 루프 실행 5단계 |

두 레이어가 협력: FLEET_ROLE_PROMPT가 모드 진입을 담당, Standing Order가 실행 절차를 담당.

---

## Autoresearch Loop Standing Order

**파일:** `packages/fleet-core/src/admiral/protocols/standing-orders/autoresearch-loop.ts`
**등록:** STANDING_ORDERS 배열 4번째(마지막) 원소. 모든 세션에 항상 주입됨.

```
id:   "autoresearch-loop"
name: "Autoresearch Loop"
```

---

### 트리거 조건 (3가지 모두 충족 시)

1. "자기개선 실행" 요청 (Mode 2 — 어젠다만이 아닌 실행 의도)
2. Enterprise가 ≥1개 항목의 어젠다를 반환함
3. 대원수가 어젠다를 검토·승인함

---

### 항목별 실행 루프 (5단계)

**Step 1 — 실행 경로 선택**
```
≥4단계 또는 크로스모듈 → Kirov plan_file → Ohio 실행
그 외               → Genesis 직접 실행
기술 경로 불명확     → Nimitz 먼저
```

**Step 2 — 개선 실행**
- 지정 캐리어에 항목의 scope + success criterion을 objective로 출격
- context에 evidence와 expected impact 포함

**Step 3 — 측정**

| 차원 | 방법 |
|------|------|
| `code_quality` | `tsc --noEmit` / `biome lint` / `wiki_drydock` — 전후 카운트 비교 |
| `prompt_quality` / `carrier_behavior` | `carrier_taskforce` (Sentinel 역할, ≥2 백엔드) — 2/3 합의 → 결정; `[NO CONSENSUS]` → 대원수 에스컬레이션 |

**Step 4 — 결과 기록**

`.fleet/autoresearch/sessions/{sessionId}.jsonl`에 한 줄 추가 (JSONL):
```json
{
  "id": "<ulid>",
  "timestamp": "<ISO-8601>",
  "dimension": "<dim>",
  "agendaItemId": "<id>",
  "description": "<summary>",
  "status": "keep|discard|blocked",
  "evidence": "<file or metric>",
  "metricBefore": 12,
  "metricAfter": 8,
  "metricUnit": "errors",
  "successCriterion": "<criterion>",
  "carrierJobIds": ["<id>"]
}
```

`sessionId`: 해당 autoresearch 실행의 날짜-시간 슬러그.

**Step 5 — Keep or Discard**

| 결과 | 동작 |
|------|------|
| 메트릭 개선 + 하드 체크 통과 | **keep** → 다음 항목 |
| 메트릭 동일/악화 | **discard** (코드 변경 되돌림) → 다음 항목 |
| 크래시 / `[NO CONSENSUS]` | **blocked** → 대원수 에스컬레이션 후 계속 |

---

### 종료 조건 (하나라도 충족 시 루프 중단)

1. 모든 어젠다 항목 처리 완료
2. `maxIterations` 도달 — `.fleet/autoresearch/config.json` 읽기; 미설정 = 무제한
3. 대원수가 명시적으로 중단
4. ≥2 연속 "blocked" 항목 (안전 차단기)

---

### 최종 보고 (대원수에게)

```
Items:   attempted=N / kept=K / discarded=D / blocked=B
Delta:   metric_before → metric_after (하드 메트릭 항목)
Log:     .fleet/autoresearch/sessions/{sessionId}.jsonl
Remaining: 미실행 항목 목록 (조기 종료 시)
Next:    Enterprise 재실행 또는 Chronicle 문서화
```

---

## maxIterations 유틸리티 (009c2e0)

**파일:** `packages/fleet-core/src/admiral/autoresearch/store.ts` (추가)

```typescript
// 세션의 현재 반복 횟수
countSessionEntries(sessionId: string): Promise<number>

// 루프 상단에서 호출하는 단일 boolean 게이트
// maxIterations 미설정 또는 0이면 항상 false (무제한)
hasReachedMaxIterations(sessionId: string): Promise<boolean>
```

---

## 테스트 시나리오 실행기 (미구현, 후속 계획)

soft metric 평가를 체계화하는 장치. `.fleet/autoresearch/scenarios/{id}.json`을 로드해 Admiral/캐리어 실행을 거쳐 checks(tool_invoked, output_schema, llm_judge)를 판정.

현재 대안: Standing Order에 명시된 `carrier_taskforce` (Sentinel 역할) ad-hoc 합의 평가.