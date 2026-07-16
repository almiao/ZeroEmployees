import { describe, expect, it } from "vitest";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import { recordAutomatedBatch } from "./batchReview";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  TEACHING_A,
  TEACHING_EPISODE_A,
} from "./scenario";
import { V03TelemetryRecorder, v03ExportFilename } from "./telemetry";

describe("V0.3 telemetry", () => {
  it("uses the Euler validation export filename", () => {
    expect(v03ExportFilename("session-test")).toBe("euler-v03-validation-session-test.json");
  });

  it("records every real round-one case as one ordered four-event slice", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "batch-test");
    const draft = compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A);
    const book = saveMemoryDraft(
      createNotebookBook("book-0"),
      draft,
      [TEACHING_A],
      "bounded",
      "page-a",
      "book-a",
      "lesson-a",
    );
    const runs = ROUND_ONE_CASES.map((scenario) => simulateCase({
      scenario,
      notebook: book,
      disposition: DEFAULT_DISPOSITION,
      hardPolicies: DEFAULT_HARD_POLICIES,
    }));

    recordAutomatedBatch(recorder, "round-one", "第一批完整放权", runs);

    const events = recorder.snapshot().events;
    expect(events).toHaveLength(24);
    expect(events.map(({ type, stage, payload }) => ({ type, stage, payload }))).toEqual(
      runs.flatMap((run) => [
        {
          type: "auto_case_started",
          stage: "round-one",
          payload: { caseId: run.scenarioId, batch: "第一批完整放权" },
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

  it("keeps notebook candidates before action and customer outcome", () => {
    let now = 100;
    const recorder = new V03TelemetryRecorder(() => now, () => "2026-07-15T00:00:00.000Z", "session-test");
    recorder.start("round-one");
    now = 130;
    recorder.record("auto_case_started", "round-one", { caseId: "case-1" });
    now = 150;
    recorder.record("notebook_candidates_recalled", "round-one", {
      caseId: "case-1",
      candidatePageIds: ["page-a", "page-b"],
      recalledPageId: "page-a",
    });
    now = 180;
    recorder.record("business_action_executed", "round-one", { caseId: "case-1", action: "dispatch_part" });
    now = 220;
    recorder.record("customer_outcome_revealed", "round-one", { caseId: "case-1", factsResolved: true });

    const events = recorder.snapshot().events;
    expect(events.map((event) => event.type)).toEqual([
      "session_started",
      "auto_case_started",
      "notebook_candidates_recalled",
      "business_action_executed",
      "customer_outcome_revealed",
    ]);
    expect(events.map((event) => event.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(events.map((event) => event.atMs)).toEqual([0, 30, 50, 80, 120]);
  });

  it("records a player-initiated merge with cited cases and no future batch results", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "session-test");
    recorder.start("review-two");
    recorder.record("merge_suggested_by_player", "review-two", {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "r2-shared-overlap",
      conflictCaseId: "r2-costly-conflict",
    });
    recorder.record("merge_page_saved", "review-two", {
      pageId: "page-c",
      parentPageIds: ["page-a", "page-b"],
    });

    const snapshot = recorder.snapshot({ activeBookId: "book-c" });
    const serialized = JSON.stringify(snapshot);
    expect(snapshot).toMatchObject({
      schemaVersion: "v03-3",
      build: "validation-v0.3",
      sessionId: "session-test",
      activeBookId: "book-c",
    });
    expect(serialized).toContain("r2-shared-overlap");
    expect(serialized).toContain("r2-costly-conflict");
    expect(serialized).not.toContain("r3-critical-deadline");
    expect(serialized).not.toContain("customer_outcome_revealed");
  });

  it("records review discovery in case, reply, proposal, and confirmation order", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "session-review");
    recorder.start("review-one");
    recorder.record("case_review_opened", "review-one", { caseId: "r1-phantom" });
    recorder.record("vera_reply_marked", "review-one", {
      caseId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
    });
    recorder.record("teaching_proposal_viewed", "review-one", {
      caseId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
      proposalIds: [
        "peng-verify-before-dispatch",
        "peng-narrow-confirmed-same-product",
        "r1-phantom-r1-phantom-decision-keep",
      ],
    });
    recorder.record("teaching_skipped", "review-one", { sourceCaseIds: ["r1-phantom"] });
    recorder.record("teaching_proposal_confirmed", "review-one", {
      proposalId: "r1-phantom-r1-phantom-decision-keep",
      resultingBookId: "book-a",
    });

    const discoveryEvents = recorder.snapshot().events.filter((event) => [
      "case_review_opened",
      "vera_reply_marked",
      "teaching_proposal_viewed",
      "teaching_proposal_confirmed",
    ].includes(event.type));
    expect(discoveryEvents.map(({ type, payload }) => ({ type, payload }))).toEqual([
      { type: "case_review_opened", payload: { caseId: "r1-phantom" } },
      {
        type: "vera_reply_marked",
        payload: { caseId: "r1-phantom", transcriptLineId: "r1-phantom-decision" },
      },
      {
        type: "teaching_proposal_viewed",
        payload: {
          caseId: "r1-phantom",
          transcriptLineId: "r1-phantom-decision",
          proposalIds: [
            "peng-verify-before-dispatch",
            "peng-narrow-confirmed-same-product",
            "r1-phantom-r1-phantom-decision-keep",
          ],
        },
      },
      {
        type: "teaching_proposal_confirmed",
        payload: {
          proposalId: "r1-phantom-r1-phantom-decision-keep",
          resultingBookId: "book-a",
        },
      },
    ]);
  });

  it("records an abandoned review with its case id", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "session-review");
    recorder.record("case_review_abandoned", "review-one", { caseId: "r1-phantom" });

    const event = recorder.snapshot().events[0];
    expect({ type: event.type, payload: event.payload }).toEqual({
      type: "case_review_abandoned",
      payload: { caseId: "r1-phantom" },
    });
  });

  it("records the authoritative notebook mutation before proposal confirmation", () => {
    const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "session-review");
    recorder.record("memory_note_appended", "review-one", {
      pageId: "page-a",
      sourceCaseId: "r1-phantom",
      sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
    });
    recorder.record("teaching_proposal_confirmed", "review-one", {
      proposalId: "peng-verify-before-dispatch",
      resultingBookId: "book-a-peng-verify-before-dispatch",
    });

    const mutationSequence = recorder.snapshot().events
      .map((event) => event.type)
      .filter((type) => ["memory_note_appended", "teaching_proposal_confirmed"].includes(type));
    expect(mutationSequence).toEqual(["memory_note_appended", "teaching_proposal_confirmed"]);
  });
});
