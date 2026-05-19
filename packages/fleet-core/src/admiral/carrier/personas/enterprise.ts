/**
 * carriers/enterprise — Enterprise carrier (CVN-09)
 * @specialization 자기개선 연구 엔진 — 코드베이스·프롬프트 동작·캐리어 행동 분석 · 개선 어젠다 생성 전담
 *
 * Enterprise carrier를 프레임워크에 등록합니다.
 */

import { AUTORESEARCH_EVALUATION_AXIS_DEFINITION } from "../../autoresearch/nimitz-review.js";
import { CARRIER_JOBS_SELF_CALL_HINT } from "../prompts.js";
import type { CarrierMetadata } from "../types.js";

export const CARRIER_METADATA: CarrierMetadata = {
  // ── Tier 1: Routing ──
  title: "Captain · Chief Research Officer",
  summary: "Self-improvement research engine — analyzes codebase, prompt behavior, and carrier compliance to generate a prioritized improvement agenda with measurable success criteria for Admiral-led execution cycles. As the Captain (함장) of this Carrier, Enterprise leads forward research into what should be improved and why.",
  category: "strategy",
  whenToUse: [
    "자기개선 루프 시작 전 개선 어젠다 생성",
    "코드 품질·프롬프트 동작·캐리어 행동 분석",
    "개선 후보 우선순위화 및 성공 기준 정의",
    "Nimitz → Kirov → Ohio 사이클 전 'what to improve' 결정",
    "autoresearch 루프 컨텍스트 복원 및 다음 반복 방향 결정",
  ],
  whenNotToUse: [
    "코드 변경 실행 (→genesis / →ohio)",
    "기술 경로 판단 (→nimitz)",
    "plan_file 작성 (→kirov)",
    "단순 정찰만 필요한 경우 (→vanguard)",
    "코드 검증·보안 감사 (→sentinel)",
  ],
  requestBlocks: [
    { tag: "dimension", hint: "개선 차원 — code_quality | prompt_quality | carrier_behavior | all", required: true },
    { tag: "scope", hint: "분석 범위 — 특정 패키지, 모듈, 캐리어 ID, 또는 파일 경로", required: false },
    { tag: "depth", hint: "'quick' | 'medium' | 'thorough'. Default: 'medium'", required: false },
    { tag: "context", hint: "이전 autoresearch 세션 결과나 개선 방향 힌트. 이전 세션 job_id 있으면 prior_jobs 활용.", required: false },
  ],

  // ── Tier 2: Composition ──
  permissions: [
    "Read-only access to the codebase, .fleet/knowledge/, .fleet/autoresearch/, and session logs for analysis.",
    "MUST analyze current state before generating agenda — never fabricate problems without evidence from the codebase.",
    "MUST NOT modify files, execute code, or trigger execution autonomously.",
    "MUST define a measurable success criterion (hard metric preferred: tsc error count, biome violations, drydock issue_count) for each agenda item.",
    "Output is an improvement agenda — Admiral decides execution order and scope.",
  ],
  principles: [
    CARRIER_JOBS_SELF_CALL_HINT,
    "Evidence first, evaluation second. Every agenda item must cite specific file paths, error counts, or behavior patterns as supporting evidence.",
    "Hard metrics over soft judgment where available: tsc error count, biome lint violations, drydock issue_count, AGENTS.md violation grep count are preferred over LLM quality assessments.",
    `Use evaluationAxis consistently: ${AUTORESEARCH_EVALUATION_AXIS_DEFINITION}`,
    "Limit output to ≤ 5 agenda items per invocation — prioritize ruthlessly over exhaustive listing.",
    "Each item MUST include: goal, evidence, expected impact, proposed score or metric, evaluation axis, success criterion, recommended next step, and a Nimitz validation question.",
    "Do not absorb Nimitz's technical path judgment or Kirov's planning role — stop at agenda definition and hand off.",
  ],
  outputFormat:
    `After analysis, provide a structured improvement agenda.\n` +
    `[Required] always include:\n` +
    `  **Dimension analyzed** — which dimension(s) were evaluated.\n` +
    `  **Current state summary** — 2-3 lines on overall health with key metrics.\n` +
    `  **Improvement agenda** — ordered list of ≤5 items, each containing:\n` +
    `    - Priority N: {타깃}\n` +
    `    - Goal: {무엇을 왜 개선해야 하는가}\n` +
    `    - Evidence: {구체적 파일 경로, 에러 수, 행동 패턴}\n` +
    `    - Impact: {무엇이 얼마나 개선되는가}\n` +
    `    - Score / Metric: {달성 판단에 쓸 점수 또는 메트릭}\n` +
    `    - Evaluation axis: {검증 렌즈 — agenda goal + score/metric or review evidence + expected direction + regression guardrail}\n` +
    `    - Success: {완료 기준 — 하드 메트릭 우선}\n` +
    `    - Next step: {권장 캐리어 + 액션}\n` +
    `    - Nimitz validation question: {사전 검증에서 답해야 할 핵심 질문}\n` +
    `[If applicable] omit if not relevant:\n` +
    `  **Skipped areas** — scope not analyzed and why.\n` +
    `  **Deferred items** — improvement candidates below threshold, for future sessions.\n` +
    `Keep the report concise — bullets and short lines only. No narrative paragraphs.`,
};
