import { describe, expect, it } from "vitest";
import { V022TelemetryRecorder } from "./telemetry";

describe("V0.2.2 telemetry recorder", () => {
  it("keeps ordered page recall before action and result", () => {
    const recorder = new V022TelemetryRecorder();
    recorder.start("shift-run");
    recorder.record("memory_page_recalled", "shift-run", { caseRunId: "run-1", pageId: "page-1" });
    recorder.record("business_action_executed", "shift-run", { caseRunId: "run-1", action: "dispatch_part" });
    recorder.record("customer_outcome_revealed", "shift-run", { caseRunId: "run-1" });

    const snapshot = recorder.snapshot();
    expect(snapshot.schemaVersion).toBe("v022-1");
    expect(snapshot.build).toBe("validation-v0.2.2");
    expect(snapshot.events.map((event) => event.seq)).toEqual([1, 2, 3, 4]);
    expect(snapshot.events[1].type).toBe("memory_page_recalled");
    expect(snapshot.events[2].type).toBe("business_action_executed");
    expect(snapshot.events[3].type).toBe("customer_outcome_revealed");
  });

  it("freezes the page before holdout and does not leak results in submissions", () => {
    const recorder = new V022TelemetryRecorder();
    recorder.start("reflection");
    recorder.record("main_experience_frozen", "reflection", { frozenPageId: "page-2" });
    recorder.record("holdout_started", "reflection", { holdoutCount: 4 });
    recorder.record("holdout_prediction_submitted", "holdout", {
      caseId: "unseen-1",
      predictsRecall: true,
      predictedAction: "dispatch_part",
      reason: "本子上写的是同款滤篮",
      confidence: 4,
    });

    const snapshot = recorder.snapshot();
    const types = snapshot.events.map((event) => event.type);
    expect(types.indexOf("main_experience_frozen")).toBeLessThan(types.indexOf("holdout_started"));
    expect(snapshot.events.at(-1)?.payload).not.toHaveProperty("actualAction");
    expect(snapshot.events.at(-1)?.payload).not.toHaveProperty("actualTrace");
  });
});
