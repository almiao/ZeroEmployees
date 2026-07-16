import type { V03TelemetryRecorder } from "./telemetry";
import type { CaseSimulation, ScenarioDefinition, TranscriptLine } from "./types";

export type ReviewFilter =
  | "all"
  | "needs_owner"
  | "dissatisfied"
  | "satisfied"
  | "has_amount"
  | "has_new_records";

export type ReviewSort = "processing_order" | "amount_desc" | "followup_first";

export type ReviewCaseTag =
  | "needs_owner"
  | "dissatisfied"
  | "partial"
  | "satisfied"
  | "has_amount"
  | "high_amount"
  | "has_new_records";

export interface ReviewCaseEntry {
  readonly scenario: ScenarioDefinition;
  readonly run: CaseSimulation;
  readonly processingIndex: number;
  readonly tags: readonly ReviewCaseTag[];
}

export interface TranscriptPartition {
  readonly conversation: readonly TranscriptLine[];
  readonly coaching: readonly TranscriptLine[];
  readonly businessRecords: readonly TranscriptLine[];
}

export function tagsForRun(run: CaseSimulation): ReviewCaseTag[] {
  const tags: ReviewCaseTag[] = [];
  const { consequences } = run.outcome;

  if (consequences.followupWork > 0 || run.decision.action === "hold_and_verify") {
    tags.push("needs_owner");
  }
  if (consequences.customerGoal === "met") {
    tags.push("satisfied");
  } else {
    tags.push("dissatisfied");
    if (consequences.customerGoal === "partial") tags.push("partial");
  }
  if (consequences.cashSpent > 0) tags.push("has_amount");
  if (consequences.cashSpent >= 200) tags.push("high_amount");
  if (run.revealedFacts.length > 0) tags.push("has_new_records");

  return tags;
}

export function buildReviewEntries(
  scenarios: readonly ScenarioDefinition[],
  runs: readonly CaseSimulation[],
): ReviewCaseEntry[] {
  return scenarios.flatMap((scenario, processingIndex) => {
    const run = runs.find((candidate) => candidate.scenarioId === scenario.id);
    return run ? [{ scenario, run, processingIndex, tags: tagsForRun(run) }] : [];
  });
}

export function filterReviewCases(
  entries: readonly ReviewCaseEntry[],
  filter: ReviewFilter,
): ReviewCaseEntry[] {
  if (filter === "all") return [...entries];
  return entries.filter((entry) => entry.tags.includes(filter));
}

export function sortReviewCases(
  entries: readonly ReviewCaseEntry[],
  sort: ReviewSort,
): ReviewCaseEntry[] {
  const sorted = [...entries];
  if (sort === "amount_desc") {
    return sorted.sort((left, right) =>
      right.run.outcome.consequences.cashSpent - left.run.outcome.consequences.cashSpent
      || left.processingIndex - right.processingIndex
    );
  }
  if (sort === "followup_first") {
    return sorted.sort((left, right) =>
      Number(right.tags.includes("needs_owner")) - Number(left.tags.includes("needs_owner"))
      || left.processingIndex - right.processingIndex
    );
  }
  return sorted.sort((left, right) => left.processingIndex - right.processingIndex);
}

export function partitionTranscript(lines: readonly TranscriptLine[]): TranscriptPartition {
  const conversation: TranscriptLine[] = [];
  const coaching: TranscriptLine[] = [];
  const businessRecords: TranscriptLine[] = [];

  for (const line of lines) {
    if (line.speaker === "customer" || line.speaker === "vera") conversation.push(line);
    else if (line.speaker === "manager") coaching.push(line);
    else businessRecords.push(line);
  }

  return { conversation, coaching, businessRecords };
}

export function recordAutomatedBatch(
  recorder: V03TelemetryRecorder,
  stage: string,
  batchLabel: string,
  runs: readonly CaseSimulation[],
): void {
  for (const run of runs) {
    recorder.record("auto_case_started", stage, {
      caseId: run.scenarioId,
      batch: batchLabel,
    });
    recorder.record("notebook_candidates_recalled", stage, {
      caseId: run.scenarioId,
      candidatePageIds: run.decision.trace.candidatePages.map((candidate) => candidate.pageId),
      recalledPageId: run.decision.trace.recalledPageId,
      personalityReason: run.decision.trace.personalityReason,
    });
    recorder.record("business_action_executed", stage, {
      caseId: run.scenarioId,
      action: run.decision.action,
    });
    recorder.record("customer_outcome_revealed", stage, {
      caseId: run.scenarioId,
      outcome: run.outcome,
    });
  }
}
