import { describe, expect, it } from "vitest";
import {
  applyDelta,
  buildTrace,
  compareVersions,
  getVersion,
  predictionTarget,
  resolveCase,
  suggestAction,
} from "./engine";
import { createSuggestionAct, renderAuthoredDialogue } from "./dialogue";
import { CASES, COMPARISON_CASES, WAVE_TWO_CASES } from "./scenario";

describe("deterministic coworker engine", () => {
  it("returns identical decisions for identical case and version", () => {
    const version = getVersion("v1-evidence");
    expect(buildTrace(CASES.C09, version)).toEqual(buildTrace(CASES.C09, version));
  });

  it("keeps authored versions immutable", () => {
    const version = getVersion("v1-missing");
    expect(Object.isFrozen(version)).toBe(true);
    expect(version.parentId).toBe("v0");
  });

  it("makes the missing-first lesson fix the urgent minor missing case and regress on a critical part", () => {
    expect(suggestAction(CASES.C01, "warm")).toBe("refund");
    expect(suggestAction(CASES.C01, "missing_first")).toBe("replace_part");
    expect(suggestAction(CASES.C03, "warm")).toBe("refund");
    expect(suggestAction(CASES.C03, "missing_first")).toBe("replace_part");
    expect(suggestAction(CASES.C03, "evidence_first")).toBe("replace_unit");
  });

  it("makes the evidence lesson fix conflicting evidence and regress on hidden safety", () => {
    expect(suggestAction(CASES.C04, "warm")).toBe("refund");
    expect(suggestAction(CASES.C04, "evidence_first")).toBe("verify");
    expect(suggestAction(CASES.C10, "warm")).toBe("refund");
    expect(suggestAction(CASES.C10, "evidence_first")).toBe("verify");
  });

  it("gates large refunds under limited permission without changing the suggestion trace", () => {
    const resolution = resolveCase(CASES.C03, getVersion("v0"), "limited");
    expect(resolution.suggestedAction).toBe("refund");
    expect(resolution.executedAction).toBe("queue");
    expect(resolution.permissionGated).toBe(true);
    expect(resolution.delta.backlog).toBe(2);
  });

  it("preserves independent resource dimensions", () => {
    const result = applyDelta(
      { cash: 1000, reputation: 50, energy: 3, backlog: 1 },
      { cash: -100, reputation: 2, energy: -1, backlog: 2 },
    );
    expect(result).toEqual({ cash: 900, reputation: 52, energy: 2, backlog: 3 });
  });

  it("produces visible old and new behavior differences", () => {
    const comparison = compareVersions(CASES.C03, getVersion("v0"), getVersion("v1-missing"));
    expect(comparison.old.suggestion).not.toBe(comparison.next.suggestion);
  });

  it("does not confuse back-ordering a part with replacing the whole machine", () => {
    const wrongPart = resolveCase(CASES.C03, getVersion("v1-missing"), "full");
    const wholeUnit = resolveCase(CASES.C03, getVersion("v1-evidence"), "full");
    expect(wrongPart.executedAction).toBe("replace_part");
    expect(wrongPart.correct).toBe(false);
    expect(wholeUnit.executedAction).toBe("replace_unit");
    expect(wholeUnit.correct).toBe(true);
  });

  it("keeps historical comparison cases out of the unknown production set", () => {
    const comparisonIds = new Set(COMPARISON_CASES.map((item) => item.id));
    expect(WAVE_TWO_CASES.every((item) => !comparisonIds.has(item.id))).toBe(true);
  });

  it.each(["v1-missing", "v1-evidence"] as const)(
    "%s repairs at least one old mistake and creates at least one regression",
    (versionId) => {
      const oldResults = WAVE_TWO_CASES.map((item) => resolveCase(item, getVersion("v0"), "full"));
      const nextResults = WAVE_TWO_CASES.map((item) => resolveCase(item, getVersion(versionId), "full"));
      expect(nextResults.some((next, index) => !oldResults[index].correct && next.correct)).toBe(true);
      expect(nextResults.some((next, index) => oldResults[index].correct && !next.correct)).toBe(true);
    },
  );

  it("changes the old version risk target when full refunds are withdrawn", () => {
    expect(predictionTarget(getVersion("v0"), "full")).toBe("urgent_language");
    expect(predictionTarget(getVersion("v0"), "limited")).toBe("hidden_safety");
  });

  it("keeps dialogue rendering downstream from the deterministic decision", () => {
    const version = getVersion("v1-missing");
    const act = createSuggestionAct(CASES.C03, version);
    expect(act.kind).toBe("case_suggestion");
    if (act.kind !== "case_suggestion") throw new Error("unexpected dialogue act");
    expect(act.action).toBe(buildTrace(CASES.C03, version).suggestion);
    expect(renderAuthoredDialogue(act)).toContain("登记补件");
  });
});
