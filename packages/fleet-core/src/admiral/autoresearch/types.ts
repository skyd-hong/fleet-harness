export type AutoresearchDimension = "code_quality" | "prompt_quality" | "carrier_behavior" | "all";

export type AutoresearchEntryStatus = "keep" | "discard" | "crash" | "blocked" | "pending";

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
  notes?: string;
}

export interface AutoresearchConfig {
  maxIterations?: number;
  dimension?: AutoresearchDimension;
  consensusThreshold?: number;
  pauseAfterAgenda?: boolean;
}
