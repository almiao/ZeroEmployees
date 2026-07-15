import { describe, expect, it } from "vitest";
import { V021TelemetryRecorder } from "./telemetry";

describe("V0.2.1 telemetry recorder", () => {
  it("keeps the frozen reflection before holdout measurements", () => {
    const recorder = new V021TelemetryRecorder();
    recorder.start("welcome");
    recorder.record("main_experience_frozen", "reflection", { finalMemoryId: "vera-memory-v2" });
    recorder.record("holdout_started", "reflection", { holdoutCount: 4 });
    recorder.record("holdout_prediction_submitted", "predict", {
      caseId: "unseen-1",
      predictedAction: "dispatch_part",
      reason: "局部缺件触发当前工作记忆",
      confidence: 4,
      responseMs: 1200,
      actionChanges: 1,
      confidenceChanges: 1,
    });

    const snapshot = recorder.snapshot();
    const eventTypes = snapshot.events.map((event) => event.type);

    expect(snapshot.build).toBe("validation-v0.2.1");
    expect(eventTypes.indexOf("main_experience_frozen")).toBeLessThan(eventTypes.indexOf("holdout_started"));
    expect(snapshot.events.at(-1)?.payload).toMatchObject({
      confidence: 4,
      responseMs: 1200,
      actionChanges: 1,
      confidenceChanges: 1,
    });
    expect(snapshot.events.at(-1)?.payload).not.toHaveProperty("predictedSource");
  });
});
