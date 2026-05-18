export type AutoresearchDimension = "code_quality" | "prompt_quality" | "carrier_behavior" | "all";

export type AutoresearchEntryStatus = "keep" | "discard" | "crash" | "blocked" | "pending";

export type AutoresearchNimitzCheckOutcome = "pass" | "fail" | "unknown";

export type AutoresearchNimitzPreValidationDecision =
  | "approved"
  | "needs_revision"
  | "rejected"
  | "inconclusive";

export type AutoresearchNimitzPostApplicationDecision =
  | "validated"
  | "needs_revision"
  | "rejected"
  | "inconclusive";

export interface AutoresearchNimitzReviewCheckOutcomes {
  agenda?: AutoresearchNimitzCheckOutcome;
  score?: AutoresearchNimitzCheckOutcome;
  evaluationAxis?: AutoresearchNimitzCheckOutcome;
  evidence?: AutoresearchNimitzCheckOutcome;
}

export interface AutoresearchNimitzPreValidationRecord {
  decision: AutoresearchNimitzPreValidationDecision;
  carrierJobId: string;
  timestamp: string;
  summary: string;
  checkOutcomes?: AutoresearchNimitzReviewCheckOutcomes;
  concerns?: string[];
  followUps?: string[];
}

export interface AutoresearchNimitzPostApplicationRecord {
  decision: AutoresearchNimitzPostApplicationDecision;
  carrierJobId: string;
  timestamp: string;
  summary: string;
  checkOutcomes?: AutoresearchNimitzReviewCheckOutcomes;
  concerns?: string[];
  followUps?: string[];
}

export interface AutoresearchNimitzReviewMetadata {
  preValidation?: AutoresearchNimitzPreValidationRecord;
  postApplication?: AutoresearchNimitzPostApplicationRecord;
}

export interface AutoresearchSessionEntry {
  id: string;
  timestamp: string;
  dimension: AutoresearchDimension;
  agendaItemId: string;
  description: string;
  status: AutoresearchEntryStatus;
  evidence?: string;
  metricBefore?: number;
  metricAfter?: number;
  metricUnit?: string;
  successCriterion?: string;
  carrierJobIds?: string[];
  nimitzReview?: AutoresearchNimitzReviewMetadata;
  notes?: string;
}

export interface AutoresearchConfig {
  maxIterations?: number;
  dimension?: AutoresearchDimension;
  consensusThreshold?: number;
  pauseAfterAgenda?: boolean;
}
