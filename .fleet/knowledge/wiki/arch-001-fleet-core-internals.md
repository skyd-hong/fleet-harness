---
id: "arch-001-fleet-core-internals"
title: "Architecture - 001 fleet-core 내부 구조 및 핵심 메커니즘"
tags: ["architecture", "fleet-core", "fleet-harness", "internal", "reference", "current"]
created: "2026-05-14T10:22:32.268Z"
updated: "2026-05-14T10:22:32.268Z"
version: 1
rawSourceRef: "raw/2026-05-14-arch-001-fleet-core-internals-source-80299aad.md"
---
# Architecture - 001 fleet-core 내부 구조 및 핵심 메커니즘

fleet-harness v0.19.0 기준. 코드베이스 전체 정찰을 통해 검증된 내부 아키텍처 참조 문서.

## 4대 아키텍처 불변 법칙

모든 기여는 이 4개 법칙에 우선적으로 부합해야 한다. 위반 시 빌드/grep 게이트에서 차단된다.

### 1. 도메인 경계 (Domain Boundary as Law)

- **`fleet-core`** — `@sbluemin/fleet-unified-agent` 외 다른 `@sbluemin/fleet-*` 패키지 및 `@anthropic-ai/*` 임포트 금지. 검증 완료: 133개 소스 파일 전체에서 위반 없음.
- **`fleet-harness`** — `fleet-core`는 반드시 루트 barrel(`@sbluemin/fleet-core`) 또는 공개 subpath로만 소비. `src/**` 직접 임포트 금지.
- **`fleet-wiki`** — 런타임 의존성은 `typebox`만 허용. 워크스페이스 패키지 임포트 전면 금지.
- **`@sbluemin/fleet-ai` 단일 게이트웨이** — `fleet-harness/src/provider.ts`만 해당 패키지를 임포트하며 4-리전 구조로 캡슐화.

### 2. 두 실행 패턴 (엄격히 분리)

| 패턴 | 서피스 | 수명 | 용도 |
|------|--------|------|------|
| **스트리밍** | `admiral.session.{ensure, sendMessage, deliverToolResults}` + `admiral.events` 모듈 채널 | 장기 ACP 세션, `sessionId` 기준 멀티플렉싱 | Pi `streamAcp` 호스트 어댑터 |
| **콜백 익스큐터** | `admiral.executor.{executeWithPool, executeOneShot}` + `ExecuteOptions.on*` 콜백 | 단일 턴, `ExecResult` 반환 | `carrier_dispatch`, `carrier_squadron`, `carrier_taskforce` |

**분리 이유**: 스트리밍은 전역 모듈 채널(다중 소비자)을, 익스큐터는 오너 스코프 유한 콜백을 사용. 혼용 시 listener 누수 또는 라우팅 충돌 발생.

### 3. Single Source of Truth (SSoT)

| 개념 | 소유 파일 | 규칙 |
|------|-----------|------|
| 세션 영속성 | `admiral/agent/internal/session-runtime.ts` | JSONL custom entries: `fleet/host-session`, `fleet/carrier-session` |
| TrackStatus enum | `admiral/_shared/carrier-job-events.ts` | 6값: `conn`, `thinking`, `done`, `error`, `cancelled`, `pending` |
| MCP 서버 URL + 토큰 라우팅 | `admiral/_shared/mcp.ts` lazy singleton | 127.0.0.1:0 단일 서버, 세션별 Bearer 토큰 |
| CLI 프로바이더 카탈로그 | `@sbluemin/fleet-unified-agent`의 `CLI_BACKENDS` | 색상·기능·프로토콜 전체 파생 |
| 익스큐터 MCP 화이트리스트 | `admiral/agent/tools.ts:EXECUTOR_MCP_TOOL_IDS` | 현재 `["carrier_jobs"]`; 추가는 이 상수 편집만으로 적용 |

### 4. 퍼블릭 서피스 규율

- `@sbluemin/fleet-core` 루트 barrel만 외부 진입점. subpath export 없음.
- `admiral/agent/internal/` 하위 파일은 절대 re-export 금지.
- `AgentToolSpec` — 단일 인터페이스가 doctrine 렌더링과 실행 핸들러를 동시에 담당.

---

## fleet-core 디렉토리 구조 (133개 .ts 파일)

```
src/
├── index.ts                        ← 루트 barrel (유일한 외부 진입점)
├── constants.ts                    ← CARRIER_COLORS, VALID_CLI_TYPES 등 (CLI_BACKENDS에서 파생)
├── public/                         ← createFleetCoreRuntime() 조합 진입점
├── admiral/                        ← Fleet 오케스트레이션 + 런타임
│   ├── _shared/
│   │   ├── mcp.ts                  ← lazy singleton HTTP 서버 (SSoT)
│   │   └── carrier-job-events.ts   ← TrackStatus enum (SSoT)
│   ├── agent/
│   │   ├── tools.ts                ← EXECUTOR_MCP_TOOL_IDS = ["carrier_jobs"]
│   │   ├── session.ts              ← 스트리밍 패턴 서피스
│   │   ├── events.ts               ← 모듈 레벨 emit 채널
│   │   ├── executor.ts             ← 콜백 패턴 서피스
│   │   └── internal/
│   │       ├── session-runtime.ts  ← JSONL 세션 영속성 (SSoT)
│   │       ├── session-engine.ts   ← ACP 세션 엔진
│   │       ├── mcp-router.ts       ← 토큰 라우팅 + FIFO
│   │       └── executor-engine.ts  ← 풀 + drift detection
│   ├── carrier/
│   │   └── personas/               ← 8개: genesis, sentinel, vanguard, nimitz,
│   │                                        kirov, ohio, tempest, chronicle
│   ├── carrier-jobs/               ← 디태치드 잡 오케스트레이션
│   ├── squadron/                   ← 병렬 멀티 인스턴스 실행
│   ├── taskforce/                  ← 멀티 프로바이더 교차 검증
│   ├── request-directive/          ← 동적 디렉티브 구성
│   ├── protocols/                  ← 운영 독트린 + standing-orders
│   └── store/                      ← fleet-store.ts (_generation 토큰 CAS)
├── admiralty/                      ← Grand Fleet 읽기 전용 파사드
├── metaphor/                       ← 해군 페르소나, operation naming
└── infra/                          ← auth, dataDir, job 아카이브, log, settings
```

---

## 세션 영속성 메커니즘

**파일**: `admiral/agent/internal/session-runtime.ts`

두 스토어 타입:
- `HostSessionStore` — `cli` 타입 → ACP `sessionId` 매핑 (customType: `"fleet/host-session"`)
- `CarrierSessionStore` — 익스큐터 `poolKey` → ACP `sessionId` 매핑 (customType: `"fleet/carrier-session"`)

JSONL 엔트리 데이터 형식:
```ts
{ action: "set", key: string, sessionId: string }
// 또는
{ action: "clear", key: string }
```

복원: `replaySessionMappings()`가 `type === "custom"` + customType 일치 필터링 후 set/clear를 로그 순서대로 재적용.

**`_generation` 토큰 (fleet-store.ts)**:
- 모든 상태 업데이트 시 단조 증가 카운터
- CAS 루프: generation 캡처 → 뮤테이터 적용 → 디스크 gen 비교 → 불일치 시 최대 5회 재시도
- JSON.stringify 델타 없으면 쓰기 건너뜀 (불필요한 I/O 방지)

---

## MCP 라우팅 아키텍처

**파일**: `admiral/_shared/mcp.ts` + `admiral/agent/internal/mcp-router.ts`

**서버 시작** (`startMcpServer()`):
- 최초 1회만 바인딩: `127.0.0.1:0` (루프백, OS 할당 포트, 불투명 `/uuid` 경로)
- 타임아웃: 30분 (bodyTimeout/keepAlive/headers) — LLM 스트림 중단 방지
- 이후 호출은 기존 서버 재사용 (lazy singleton)

**세션별 Bearer 토큰 격리**:
- 각 ACP 세션마다 고유 Bearer 토큰 생성
- `toolCallArrivedCallbacks Map`: 토큰 → 콜백
- `pendingToolCalls Map`: 토큰 → FIFO 큐

**FIFO 불변식**:
- `resolveNextToolCall`은 `pendingToolCalls[token][0].toolCallId`와 반드시 일치해야 함
- 결과가 MCP 호출 전 도착: `pendingResults[token]`에 선(先)큐잉
- 순서 불일치 시 에러 throw — 비순서 해결 불가

**익스큐터 화이트리스트**:
```ts
// admiral/agent/tools.ts
export const EXECUTOR_MCP_TOOL_IDS = ["carrier_jobs"] as const;
```
- 캐리어(서브에이전트)는 MCP를 통해 `carrier_jobs`만 호출 가능
- `carrier_dispatch` / `carrier_squadron` / `carrier_taskforce`는 호스트 전용

---

## CLI_BACKENDS SSoT (engines/packages/unified-agent)

**파일**: `engines/packages/unified-agent/src/config/CliConfigs.ts`

7개 등록 프로바이더 (v0.19.0 기준):

| id | 프로토콜 | 특이사항 |
|----|----------|---------|
| `claude` | ACP (npx 브릿지) | effort: `_meta.claudeCode.options.effort` |
| `claude-zai` | ACP (npx 브릿지) | `ANTHROPIC_BASE_URL` env로 Z.AI 라우팅 |
| `claude-kimi` | ACP (npx 브릿지) | Moonshot Kimi base URL |
| `codex` | ACP npx 또는 AppServer | `CODEX_USE_ACP` env로 전환 |
| `gemini` | ACP direct (no npx) | 시스템 롤 미지원; `firstPromptPending` prefix 주입 |
| `opencode-go` | ACP direct | 시스템 롤 미지원; `firstPromptPending` prefix 주입 |
| `cursor` | ACP direct | 신규 진입 |

`CARRIER_COLORS`, `CARRIER_BG_COLORS`, `VALID_CLI_TYPES`, `TASKFORCE_CLI_TYPES`는 모두 이 상수에서 자동 파생.

---

## fleet-harness 부트 시퀀스

`bin/fleet-main.mjs` → `main(argv, { extensionFactories: [fleetExtension] })`

`boot.ts:bootFleet(ctx: ExtensionAPI)` 9단계:
1. `registerBoot()` — 라이프사이클 + HUD
2. `registerProviderRuntime()` — Pi 프로바이더 등록 + ACP 스트리밍
3. `registerFleetLifecycle()` — Grand Fleet 디스패치
4. `registerFleetWiki()` — Wiki 툴 등록 (9개 MCP 툴)
5. `registerMetaphor()` — 월드뷰 + operation naming
6. `registerJob()` — 캐리어 잡 라이프사이클
7. `registerSettings()` — Fleet 설정 동기화
8. `registerToolRegistry()` — Pi 툴 바인딩
9. `registerSystemSettingsCommand()` — 시스템 UI

**Grand Fleet**: `PI_GRAND_FLEET_ROLE` env var로 활성화. `"admiralty"` = 다중 Fleet 오케스트레이터; `"fleet"` = 단일 워커; 미설정 = 생략(하위 호환).