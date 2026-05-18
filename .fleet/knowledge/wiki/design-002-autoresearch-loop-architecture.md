---
id: "design-002-autoresearch-loop-architecture"
title: "Design - 002 Autoresearch 루프 아키텍처 확정 결정사항"
tags: ["design", "autoresearch", "enterprise", "loop-architecture", "researcher", "reference", "current"]
created: "2026-05-18T10:18:43.356Z"
updated: "2026-05-18T10:18:43.356Z"
version: 1
rawSourceRef: "raw/2026-05-18-design-002-autoresearch-loop-architecture-source-f8575608.md"
---
# Design - 002 Autoresearch 루프 아키텍처 확정 결정사항

design-001(2026-05-14)의 미결 질문들을 해소하고 아키텍처를 확정한 기록. **`feat/researcher_carrier` 브랜치 기준.**

---

## 확정된 결정사항

### 1. Admiral이 루프 제어자

캐리어는 `carrier_dispatch`를 호출할 수 없음 → Researcher(Enterprise)가 루프를 제어하는 것은 아키텍처적으로 불가능. Admiral이 유일한 오케스트레이터.

```
"자기개선: [dimension] 개선 실행"
  ↓
Admiral → Enterprise 출격 → 어젠다 수신
  ↓
[루프]
  어젠다 item 선택
  → Nimitz → Kirov → Ohio → Sentinel
  → 메트릭 측정 (하드 체크 or Task Force)
  → keep: .fleet/autoresearch/sessions/{id}.jsonl에 기록
  → discard: 되돌림 + 기록
  → 다음 item 또는 대원수 에스컬레이션
대원수 보고
```

---

### 2. Enterprise 역할 범위

**어젠다 생성만. 루프 제어 안 함.**

```
Enterprise가 하는 것:
  현재 상태 분석 (Vanguard-style)
  개선 후보 발굴 + 우선순위화
  성공 기준 정의
  구조화된 어젠다 반환 → Admiral이 실행 결정

Enterprise가 안 하는 것:
  루프 반복 제어 (Admiral)
  기술 경로 판단 (Nimitz)
  plan_file 작성 (Kirov)
  실행 (Ohio)
  검증 (Sentinel)
```

단일 Enterprise, `dimension` 파라미터로 차원 구분 — 별도 CarrierBehaviorResearcher 불필요.

---

### 3. 사용자 개입 모델

**"자기개선" 키워드**로 일반 fleet-action과 모드 분리.

| 트리거 | 동작 |
|--------|------|
| `"자기개선: [dimension] 분석만"` | Enterprise → 어젠다 생성 → 대원수 제시 → 종료 |
| `"자기개선: [dimension] 개선 실행"` | Enterprise → 어젠다 → Admiral이 루프 자동 실행 |

**사용자 게이트 위치:**
1. 어젠다 리뷰 (실행 전 수정 가능)
2. 각 Ohio 완료 보고 후 (계속/중단)
3. 루프 종료 후 (전체 결과 리뷰)

---

### 4. 컨텍스트 생존 전략

`.fleet/autoresearch/sessions/{id}.jsonl` — append-only JSONL.

```
.fleet/autoresearch/
  sessions/{id}.jsonl    ← 실험 이력 (keep/discard/crash 기록)
  scenarios/{id}.json    ← 테스트 시나리오
  traces/{id}.json       ← 골든 트레이스
  config.json            ← 루프 설정 (maxIterations, dimension, threshold)
```

Fleet wiki = 정제된 지식용. 루프 원시 로그는 `.fleet/autoresearch/`에 분리.
Admiral이 루프 재개 시 `.jsonl` 읽어서 "어디까지 했는가" 복원.

---

### 5. 하드 vs 소프트 메트릭 경계

**소프트라고 생각했던 것 대부분을 하드로 만들 수 있음:**

| 유형 | 메트릭 | Oracle |
|------|--------|--------|
| **하드** | tsc error count, biome violations, drydock issue_count, AGENTS.md grep count, outputFormat schema compliance, tool call whitelist check | 결정론적 |
| **소프트** | fleet-action 프로토콜 준수 품질, 종합 판단 품질 | LLM judge 필요 |

**원칙: 가능한 한 하드 쪽으로 당긴 뒤 나머지만 Task Force.**

**Task Force 합의 임계값:**
```
claude + codex + gemini 각각 평가
→ 2/3 이상 동의 = keep
→ 불일치 = [NO CONSENSUS] = human gate
```
*(openai/evals SelfConsistencySolver 패턴)*

---

### 6. 테스트 시나리오 구조

AgentBench 패턴 기반:

```json
{
  "scenario_id": "fleet-action-phase1-compliance",
  "input": "fleet-core 세션 영속성 버그 조사",
  "checks": [
    {"type": "tool_invoked", "tool": "carrier_dispatch"},
    {"type": "output_schema", "required_sections": ["Executed", "Context Confidence"]},
    {"type": "llm_judge", "rubric": "Vanguard 출격 전 내부 지식 감사를 했는가?"}
  ]
}
```

**골든 트레이스 생성:** Enterprise가 평가 필요를 식별 → Nimitz가 "좋은 실행"의 기준 정의 → Kirov가 시나리오 JSON으로 변환. 수동 녹화 불필요.

---

## Enterprise 캐리어 구현 (완료)

**브랜치:** `feat/researcher_carrier` · **커밋:** `054b4dd`

| 항목 | 값 |
|------|-----|
| 파일 | `packages/fleet-core/src/admiral/carrier/personas/enterprise.ts` (신규) |
| slot | 9 |
| id | `enterprise` |
| displayName | `Enterprise` |
| cli | `claude` |
| model | `sonnet` |
| effort | `high` |
| category | `strategy` |

**이름 선택 이유:** USS Enterprise (CVN-80) — 탐험·발견의 상징. 자기개선 루프의 "미지 영역 탐색" 역할과 일치.

---

## 잔여 미결 사항

- autoresearch.jsonl 정확한 스키마 설계
- Admiral 시스템 프롬프트에 "자기개선" 키워드 감지 주입
- 루프 종료 조건 구현 (maxIterations 위치 및 강제 방식)
- 테스트 시나리오 실행기 구현