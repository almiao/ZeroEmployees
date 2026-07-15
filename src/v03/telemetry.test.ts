import { describe, expect, it } from "vitest";
import { V03TelemetryRecorder } from "./telemetry";

describe("V0.3 telemetry", () => {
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
      schemaVersion: "v03-1",
      build: "validation-v0.3",
      sessionId: "session-test",
      activeBookId: "book-c",
    });
    expect(serialized).toContain("r2-shared-overlap");
    expect(serialized).toContain("r2-costly-conflict");
    expect(serialized).not.toContain("r3-critical-deadline");
    expect(serialized).not.toContain("customer_outcome_revealed");
  });
});
