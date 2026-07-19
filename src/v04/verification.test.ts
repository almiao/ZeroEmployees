import { describe, expect, it } from "vitest";
import {
  allArtifactsOpened,
  assertVerificationSpec,
  initialVerification,
  markPair,
  openArtifact,
  requiredFindings,
  routeLockReason,
  routeRequirementStatus,
  routeUnlocked,
  verificationRecord,
  type CaseVerificationSpec,
  type VerificationState,
} from "./verification";
import { verificationSpecFor } from "./verificationContent";

const spec = verificationSpecFor("t03")!;

function openAll(state: VerificationState): VerificationState {
  return spec.artifacts.reduce((current, { id }) => openArtifact(current, id), state);
}

describe("verification engine", () => {
  it("registers a pilot spec for t03 and none for unmigrated cases", () => {
    expect(spec).not.toBeNull();
    expect(verificationSpecFor("t01")).toBeNull();
  });

  it("refuses to mark fields from unopened artifacts", () => {
    const state = openArtifact(initialVerification(), "t03-order");
    expect(() => markPair(spec, state, "t03-ord-signed", "t03-ph-time", "corroborate"))
      .toThrow("原始件尚未打开");
  });

  it("confirms authored findings and records them in order", () => {
    let state = openAll(initialVerification());
    const first = markPair(spec, state, "t03-ph-time", "t03-ord-signed", "corroborate");
    expect(first.outcome.type).toBe("finding");
    state = first.state;
    const second = markPair(spec, state, "t03-dev-selftest", "t03-ph-content", "corroborate");
    expect(second.outcome.type).toBe("finding");
    state = second.state;

    const record = verificationRecord(spec, state);
    expect(record.map(({ findingId }) => findingId)).toEqual(["t03-same-day", "t03-function-ok"]);
    expect(record[0].clauseId).toBe("2.1");
    expect(state.missCount).toBe(0);
  });

  it("rejects the right pair with the wrong claim without confirming", () => {
    const state = openAll(initialVerification());
    const wrong = markPair(spec, state, "t03-ph-time", "t03-ord-signed", "mismatch");
    expect(wrong.outcome.type).toBe("wrong_claim");
    expect(wrong.state.confirmedFindingIds).toHaveLength(0);
    expect(wrong.state.missCount).toBe(1);
    expect(wrong.state.lastResponse).toContain("不是你标记的那种");
  });

  it("marks pair order-insensitively and reports repeats without duplicating", () => {
    let state = openAll(initialVerification());
    state = markPair(spec, state, "t03-ord-signed", "t03-ph-time", "corroborate").state;
    const repeat = markPair(spec, state, "t03-ph-time", "t03-ord-signed", "corroborate");
    expect(repeat.outcome.type).toBe("repeat");
    expect(repeat.state.confirmedFindingIds).toHaveLength(1);
  });

  it("answers decoys neutrally regardless of claim and counts misses", () => {
    let state = openAll(initialVerification());
    const decoy = markPair(spec, state, "t03-dev-serial", "t03-ord-channel", "mismatch");
    expect(decoy.outcome).toMatchObject({ type: "decoy" });
    state = decoy.state;
    const miss = markPair(spec, state, "t03-ord-model", "t03-ph-film", "corroborate");
    expect(miss.outcome).toMatchObject({ type: "miss", response: spec.missResponse });
    expect(miss.state.missCount).toBe(2);
    expect(miss.state.confirmedFindingIds).toHaveLength(0);
  });

  it("unlocks routes by confirmed findings and names the missing proof", () => {
    let state = openAll(initialVerification());
    expect(allArtifactsOpened(spec, state)).toBe(true);
    expect(routeUnlocked(spec, state, "price_protect")).toBe(false);
    expect(routeLockReason(spec, state, "price_protect"))
      .toBe("还需证明：划痕到货当日已有记录、功能不受影响");

    state = markPair(spec, state, "t03-ph-time", "t03-ord-signed", "corroborate").state;
    expect(routeUnlocked(spec, state, "replace")).toBe(true);
    expect(routeUnlocked(spec, state, "price_protect")).toBe(false);
    expect(routeLockReason(spec, state, "price_protect")).toBe("还需证明：功能不受影响");

    state = markPair(spec, state, "t03-ph-content", "t03-dev-selftest", "corroborate").state;
    expect(routeUnlocked(spec, state, "price_protect")).toBe(true);
    expect(routeLockReason(spec, state, "price_protect")).toBeNull();
  });

  it("exposes proof targets and per-route requirement status", () => {
    let state = openAll(initialVerification());
    expect(requiredFindings(spec).map(({ id }) => id))
      .toEqual(["t03-same-day", "t03-function-ok"]);
    state = markPair(spec, state, "t03-ph-time", "t03-ord-signed", "corroborate").state;
    expect(routeRequirementStatus(spec, state, "price_protect")).toEqual([
      { findingId: "t03-same-day", label: "划痕到货当日已有记录", satisfied: true },
      { findingId: "t03-function-ok", label: "功能不受影响", satisfied: false },
    ]);
    expect(routeRequirementStatus(spec, state, "repair")).toEqual([]);
  });

  it("falls back to the opened-artifacts gate for unlisted routes", () => {
    let state = initialVerification();
    expect(routeUnlocked(spec, state, "repair")).toBe(false);
    expect(routeLockReason(spec, state, "repair")).toBe("请先打开全部原始件");
    state = openAll(state);
    expect(routeUnlocked(spec, state, "repair")).toBe(true);
  });

  it("rejects malformed authored specs", () => {
    const bad: CaseVerificationSpec = {
      ...spec,
      findings: [{
        id: "broken",
        kind: "conflict",
        fieldIds: ["t03-ord-signed", "missing-field"],
        statement: "引用了不存在的字段",
      }],
    };
    expect(() => assertVerificationSpec(bad)).toThrow("不存在的字段");
  });
});
