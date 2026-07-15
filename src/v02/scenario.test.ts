import { describe, expect, it } from "vitest";
import { V02_DIALOGUE_LINES, V02_DRAFTS, V02_SCALE_DRAFTS } from "./dialogue";
import { V02_CONVERSATIONS, V02_CONVERSATION_ORDER, V02_SCALE_MOMENT } from "./scenario";

describe("v0.2 authored validation path", () => {
  it("keeps the three live customers in one deterministic causal order", () => {
    expect(V02_CONVERSATION_ORDER).toEqual(["lin-mo", "su-qiao", "zhou-ke"]);
  });

  it("puts the first positive rescue inside the 90 second validation window", () => {
    const lin = V02_CONVERSATIONS["lin-mo"];
    const refund = lin.endings.find((ending) => ending.id === "lin-full-refund");
    const rescue = lin.endings.find((ending) => ending.id === "lin-same-day-part");

    expect(lin.successWindowSeconds).toBeLessThanOrEqual(90);
    expect(rescue?.factsResolved).toBe(true);
    expect(rescue?.serviceRestoredBeforeNeed).toBe(true);
    expect(rescue?.storeCost).toBeLessThan(refund?.storeCost ?? 0);
  });

  it("makes the active and shadow versions visibly diverge on the next real customer", () => {
    const firstBeat = V02_CONVERSATIONS["su-qiao"].beats[0];
    const active = V02_DRAFTS[firstBeat.activeDraftId ?? ""];
    const shadow = V02_DRAFTS[firstBeat.shadowDraftId ?? ""];

    expect(active).toBeDefined();
    expect(shadow).toBeDefined();
    expect(active.proposedRemedyId).not.toBe(shadow.proposedRemedyId);
    expect(active.text).not.toBe(shadow.text);
  });

  it("keeps both expensive boundary remedies defensible while late part replacement fails the factual guardrail", () => {
    const endings = V02_CONVERSATIONS["zhou-ke"].endings;
    const unit = endings.find((ending) => ending.id === "zhou-replace-unit");
    const refund = endings.find((ending) => ending.id === "zhou-refund");
    const latePart = endings.find((ending) => ending.id === "zhou-replace-part-late");

    expect(unit).toMatchObject({ factsResolved: true, serviceRestoredBeforeNeed: true });
    expect(refund).toMatchObject({ factsResolved: true, serviceRestoredBeforeNeed: true });
    expect(latePart).toMatchObject({ factsResolved: false, serviceRestoredBeforeNeed: false });
  });

  it("offers exactly three scale drafts, one review, and a real delegation split", () => {
    expect(V02_SCALE_MOMENT.handsOnBudget).toBe(1);
    expect(V02_SCALE_DRAFTS).toHaveLength(3);
    expect(V02_SCALE_DRAFTS.filter((draft) => draft.safeToDelegate)).toHaveLength(2);
    expect(V02_SCALE_DRAFTS.filter((draft) => !draft.safeToDelegate)).toHaveLength(1);
  });

  it("keeps full reasoning locked until resolution and never authors a global correct field", () => {
    const allDrafts = [...Object.values(V02_DRAFTS), ...V02_SCALE_DRAFTS];
    expect(allDrafts.every((draft) => draft.fullTrace.revealAfter === "resolution")).toBe(true);
    expect(JSON.stringify({
      conversations: V02_CONVERSATIONS,
      drafts: allDrafts,
      lines: V02_DIALOGUE_LINES,
    })).not.toContain('"correct"');
  });
});
