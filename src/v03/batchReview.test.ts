import { describe, expect, it } from "vitest";
import {
  buildReviewEntries,
  filterReviewCases,
  partitionTranscript,
  recordAutomatedBatch,
  sortReviewCases,
  tagsForRun,
} from "./batchReview";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  TEACHING_A,
  TEACHING_EPISODE_A,
} from "./scenario";
import { V03TelemetryRecorder } from "./telemetry";
import type { CaseSimulation, NotebookBookVersion, ScenarioDefinition } from "./types";

function broadBook(): NotebookBookVersion {
  return saveMemoryDraft(
    createNotebookBook("book-0"),
    compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
    [TEACHING_A],
    "broad",
    "page-a-broad",
    "book-a-broad",
    "lesson-a-broad",
  );
}

function simulate(book: NotebookBookVersion, scenario: ScenarioDefinition): CaseSimulation {
  return simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

const book = broadBook();
const runs = ROUND_ONE_CASES.map((scenario) => simulate(book, scenario));
const entries = buildReviewEntries(ROUND_ONE_CASES, runs);

describe("batch review tags and entries", () => {
  it("derives review tags only from observable run outcomes", () => {
    for (const run of runs) {
      const tags = tagsForRun(run);
      expect(tags.includes("needs_owner")).toBe(
        run.outcome.consequences.followupWork > 0 || run.decision.action === "hold_and_verify",
      );
      expect(tags.includes("satisfied")).toBe(run.outcome.consequences.customerGoal === "met");
      expect(tags.includes("dissatisfied")).toBe(run.outcome.consequences.customerGoal !== "met");
      expect(tags.includes("partial")).toBe(run.outcome.consequences.customerGoal === "partial");
      expect(tags.includes("has_amount")).toBe(run.outcome.consequences.cashSpent > 0);
      expect(tags.includes("high_amount")).toBe(run.outcome.consequences.cashSpent >= 200);
      expect(tags.includes("has_new_records")).toBe(run.revealedFacts.length > 0);
    }
  });

  it("builds six entries in scenario order and skips a missing run", () => {
    expect(entries).toHaveLength(6);
    expect(entries.map((entry) => entry.scenario.id)).toEqual(ROUND_ONE_CASES.map((scenario) => scenario.id));
    expect(entries.map((entry) => entry.processingIndex)).toEqual([0, 1, 2, 3, 4, 5]);

    const reordered = [ROUND_ONE_CASES[2], ROUND_ONE_CASES[0], ROUND_ONE_CASES[1]];
    const availableRuns = runs.filter((run) => run.scenarioId !== ROUND_ONE_CASES[0].id);
    const built = buildReviewEntries(reordered, availableRuns);
    expect(built.map((entry) => [entry.scenario.id, entry.processingIndex])).toEqual([
      [ROUND_ONE_CASES[2].id, 0],
      [ROUND_ONE_CASES[1].id, 2],
    ]);
  });
});

describe("batch review filtering and sorting", () => {
  it("filters stable copies by observable tags", () => {
    const all = filterReviewCases(entries, "all");
    expect(all).toEqual(entries);
    expect(all).not.toBe(entries);
    expect(filterReviewCases(entries, "has_new_records").map((entry) => entry.scenario.id))
      .toEqual(["r1-phantom"]);

    const dissatisfied = filterReviewCases(entries, "dissatisfied");
    expect(dissatisfied.every((entry) => entry.run.outcome.consequences.customerGoal !== "met")).toBe(true);
    expect(dissatisfied.map((entry) => entry.processingIndex))
      .toEqual([...dissatisfied].map((entry) => entry.processingIndex).sort((left, right) => left - right));
  });

  it("sorts by processing order and descending amount with deterministic ties", () => {
    const reversed = [...entries].reverse();
    expect(sortReviewCases(reversed, "processing_order").map((entry) => entry.scenario.id))
      .toEqual(entries.map((entry) => entry.scenario.id));

    const byAmount = sortReviewCases(entries, "amount_desc");
    expect(byAmount.map((entry) => entry.run.outcome.consequences.cashSpent))
      .toEqual([...entries]
        .map((entry) => entry.run.outcome.consequences.cashSpent)
        .sort((left, right) => right - left));
    for (let index = 1; index < byAmount.length; index += 1) {
      if (byAmount[index - 1].run.outcome.consequences.cashSpent === byAmount[index].run.outcome.consequences.cashSpent) {
        expect(byAmount[index - 1].processingIndex).toBeLessThan(byAmount[index].processingIndex);
      }
    }
  });

  it("puts owner follow-up first and preserves processing order within both groups", () => {
    const sorted = sortReviewCases([...entries].reverse(), "followup_first");
    const expected = [
      ...entries.filter((entry) => entry.tags.includes("needs_owner")),
      ...entries.filter((entry) => !entry.tags.includes("needs_owner")),
    ];
    expect(sorted.map((entry) => entry.scenario.id)).toEqual(expected.map((entry) => entry.scenario.id));
  });

  it("does not mutate the source entries when filtering or sorting", () => {
    const before = entries.map((entry) => ({
      id: entry.scenario.id,
      processingIndex: entry.processingIndex,
      tags: [...entry.tags],
    }));
    filterReviewCases(entries, "needs_owner");
    sortReviewCases(entries, "amount_desc");
    sortReviewCases(entries, "followup_first");
    expect(entries.map((entry) => ({
      id: entry.scenario.id,
      processingIndex: entry.processingIndex,
      tags: [...entry.tags],
    }))).toEqual(before);
  });
});

describe("batch review transcript and telemetry", () => {
  it("partitions teaching dialogue by operational purpose", () => {
    const partition = partitionTranscript(TEACHING_A.openingTranscript);
    expect(partition.conversation.map((line) => line.speaker)).toEqual([
      "customer", "vera", "customer", "vera", "customer", "vera",
    ]);
    expect(partition.coaching.map((line) => line.speaker)).toEqual(["manager", "manager"]);
    expect(partition.businessRecords.map((line) => line.speaker)).toEqual(["warehouse"]);
    expect([
      ...partition.conversation,
      ...partition.coaching,
      ...partition.businessRecords,
    ]).toHaveLength(TEACHING_A.openingTranscript.length);
  });

  it("records four ordered automation events for each real run", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-16T00:00:00.000Z", "batch-test");
    const selectedRuns = runs.slice(0, 2);
    recordAutomatedBatch(recorder, "round-one", "batch-one", selectedRuns);

    const events = recorder.snapshot().events;
    expect(events.map(({ type, stage, payload }) => ({ type, stage, payload }))).toEqual(
      selectedRuns.flatMap((run) => [
        {
          type: "auto_case_started",
          stage: "round-one",
          payload: { caseId: run.scenarioId, batch: "batch-one" },
        },
        {
          type: "notebook_candidates_recalled",
          stage: "round-one",
          payload: {
            caseId: run.scenarioId,
            candidatePageIds: run.decision.trace.candidatePages.map((candidate) => candidate.pageId),
            recalledPageId: run.decision.trace.recalledPageId,
            personalityReason: run.decision.trace.personalityReason,
          },
        },
        {
          type: "business_action_executed",
          stage: "round-one",
          payload: { caseId: run.scenarioId, action: run.decision.action },
        },
        {
          type: "customer_outcome_revealed",
          stage: "round-one",
          payload: { caseId: run.scenarioId, outcome: run.outcome },
        },
      ]),
    );
  });
});
