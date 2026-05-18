---
id: "design-001-fleet-autoresearch"
title: "Design - 001 Fleet Autoresearch 자기개선 루프 설계 구상"
tags: ["design", "autoresearch", "researcher", "self-improvement", "metrics", "task-force", "reference", "current"]
created: "2026-05-14T12:23:55.482Z"
updated: "2026-05-14T12:23:55.482Z"
version: 1
rawSourceRef: "raw/2026-05-14-design-001-fleet-autoresearch-source-c7a5c704.md"
---
# Design - 001 Fleet Autoresearch 자기개선 루프 설계 구상

Fleet 자체(또는 임의 코드베이스)를 자율적으로 개선하는 루프에 대한 설계 탐색. **현재 구현 미착수 — 설계 단계.**

karpathy/autoresearch와 davebcn87/pi-autoresearch 분석을 통해 Fleet 고유 설계 방향 도출.

---

## 레퍼런스 분석

### karpathy/autoresearch

GPT 모델 하이퍼파라미터·아키텍처를 AI 에이전트가 자율 실험하는 overnight ML 리서치 루프.

**루프 (시간당 ~5회):**
```
program.md + train.py 읽기
  → train.py 수정 (실험 아이디어)
  → git commit → uv run train.py (5분 고정)
  → val_bpb 추출
  → 개선됨? keep (브랜치 전진) : git reset
  → results.tsv 기록 → 반복
```

**핵심 설계 결정:**
- 단일 스칼라 메트릭 (`val_bpb`) — 수학적 oracle, 판단 모호성 없음
- 고정 5분 예산 — 모든 실험 결과가 직접 비교 가능
- 단순성 편향: "코드 삭제로 0.001 개선? 무조건 keep. 20줄 추가로 0.001 개선? 아마 아니다."
- "멈춰서 계속할지 물어보지 마라" — 자율성 강제
- "다음에 무엇을 실험할지"는 LLM 창의성에 위임 (자동 탐색 전략 없음)

---

### davebcn87/pi-autoresearch

pi-coding-agent 위의 domain-agnostic 최적화 루프 익스텐션 (fleet-harness와 같은 베이스).

**핵심 구조:**
- 3개 툴: `init_experiment`, `run_experiment` (METRIC 파싱), `log_experiment` (keep|discard|crash|checks_failed)
- 3개 스킬: `autoresearch-create`, `autoresearch-finalize`, `autoresearch-hooks`
- 단일 pi 에이전트가 자율 루프 — 캐리어 없음

**MAD 기반 confidence:**
```
Confidence = |best_improvement| / MAD(all_runs)
≥ 2.0× 🟢  1.0–2.0× 🟡  < 1.0× 🔴
```
조언 역할, 강제 폐기 없음. LLM이 최종 판단.

**컨텍스트 생존:**
`autoresearch.jsonl` (append-only) + `autoresearch.md` (living doc) → 컨텍스트 리셋 이후에도 재개 가능.

**선택적 품질 게이트:**
`autoresearch.checks.sh` — 벤치마크 통과 후 실행. 실패 시 `checks_failed` (코드 되돌림, 로그 보존).

---

## 핵심 통찰

> **두 시스템이 자율 루프를 돌릴 수 있는 이유: 단일 스칼라 메트릭.**
> karpathy = `val_bpb`, pi-autoresearch = `METRIC name=value` (사용자 정의).
> "이게 더 나은가?"를 숫자 하나로 판단할 수 있을 때 루프가 작동한다.

---

## Fleet Autoresearch 설계 방향

### 1차 목표: Fleet 자체 개선

### 3개 차원 (다차원 메트릭)

#### 차원 1 — 코드 품질
| 항목 | 내용 |
|------|------|
| 목표 | tsc 에러·biome 위반·drydock 이슈·AGENTS.md 위반 감소 |
| 메트릭 | **하드** — tsc error count + biome violation count + `wiki_drydock` issue_count + AGENTS.md 위반 grep count |
| Oracle | 수학적 (틀릴 수 없음) |
| 자율화 | 완전 자율 루프 가능 |

#### 차원 2 — 프롬프트 품질
| 항목 | 내용 |
|------|------|
| 목표 | Admiral이 fleet-action 프로토콜 의도대로 동작 |
| 메트릭 | **소프트** — Task Force 합의 (claude+codex+gemini) |
| 보조 신호 | Ohio Deviations 카운트, Sentinel findings, 잘못된 캐리어 재디스패치 수 |
| 자율화 | 강한 합의 → 자율 / 분열 → human gate |

#### 차원 3 — 캐리어 행동 품질
| 항목 | 내용 |
|------|------|
| 목표 | 캐리어가 페르소나 계약(permissions·principles·outputFormat) 준수 |
| 메트릭 | **소프트** — Task Force 합의 |
| 자율화 | 차원 2와 동일 (통합 가능) |

---

### Researcher 캐리어 역할

현재 파이프라인의 공백 레이어:

```
[현재]
Vanguard (현재 상태) → Nimitz (기술 경로 판단) → Kirov → Ohio

[Researcher 삽입]
Vanguard → Researcher (개선 어젠다 생성) → Nimitz → Kirov → Ohio
```

**Researcher의 임무:** "무엇을 왜 개선해야 하는가" 발굴. Vanguard처럼 현재 상태를 보고하지 않고, Nimitz처럼 기술 경로를 선택하지 않는다 — 그 사이의 **"개선 후보 발굴 및 우선순위화"** 가 핵심.

**제약:** `carrier_dispatch` 호출 불가 (호스트 전용). Admiral에게 구조화된 어젠다를 반환하고, Admiral이 다음 캐리어 출격을 결정.

**출력 계약:**
```
Priority 1: {개선 타깃}
  현재 문제: ...
  예상 임팩트: ...
  다음 단계: Nimitz (기술 경로 판단 필요)
  성공 기준: Sentinel이 X를 확인하면 완료

Priority 2: ...

권고 실행 순서: Priority 1 → 2 (순차 의존)
```

---

### Task Force = 소프트 메트릭의 메타 검증자

**문제:** Sentinel의 "이 프롬프트가 더 나은가?" 판단 자체가 LLM 판단 — 누가 검증하는가?

**해결:** `carrier_taskforce` (claude+codex+gemini 동시 평가) → 합의가 신뢰도.

pi-autoresearch MAD와 동일 철학:

| | pi-autoresearch | Fleet 소프트 차원 |
|--|----------------|-----------------|
| 단일 측정 노이즈 | 한 번 벤치마크 실행 | 한 모델의 판단 편향 |
| 노이즈 감소 | 여러 실행 → MAD | 여러 모델 → 합의 |
| confidence | `\|delta\| / MAD` | 합의 강도 |
| divergence | 노이즈 내 신호 | 메트릭 자체 모호 신호 |

**한계:** 수학적 oracle이 아님. 완전하지 않지만, 충분히 좋은 확률적 oracle. 이미 Fleet 인프라에 존재 — 신규 구축 불필요.

---

### 신뢰도 계층

```
차원 1 (코드 품질)     수학적 oracle   → 완전 자율
차원 2·3 (소프트)     확률적 oracle   → 합의 시 자율 / 분열 시 human gate
```

---

## 미결 설계 질문

1. 차원 2·3의 "테스트 시나리오"를 어떻게 정의할 것인가
2. Task Force 합의 임계값 — 몇 개 모델이 동의해야 keep인가
3. 차원별 독립 Researcher vs. 단일 Researcher (dimension 파라미터)
4. 컨텍스트 생존 전략 — pi-autoresearch처럼 JSONL, 또는 fleet-wiki 패치로