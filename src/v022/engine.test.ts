import { describe, expect, it } from "vitest";
import {
  advanceKnownFacts,
  appendPageNote,
  compileMemoryDraft,
  deriveUsageSummary,
  initialKnownFacts,
  saveMemoryDraft,
  simulateCase,
  strikeLastNote,
} from "./engine";
import {
  DEFAULT_BASE_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  JIANG_TIAN,
  LIN_MO,
  LUO_QING,
  PENG_HAO,
  V022_SHIFT_CASES,
  ZHOU_KE,
} from "./scenario";
import { ZHOU_KE as LATE_ZHOU_V021 } from "../v021/scenario";
import type {
  MemoryDraft,
  MemoryScope,
  NotebookPageVersion,
  ScenarioDefinition,
  TeachingEpisode,
} from "./types";

const TEACHING_EPISODE: TeachingEpisode = {
  caseId: LIN_MO.id,
  actionSequence: ["ask", "pin_fact", "rewrite", "approve"],
  usedFactIds: ["lin-localized", "lin-minor", "lin-functional", "lin-evidence"],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

function draft(): MemoryDraft {
  return compileMemoryDraft(TEACHING_EPISODE, LIN_MO);
}

function page(scope: MemoryScope, id = `page-${scope}`): NotebookPageVersion {
  return saveMemoryDraft(draft(), scope, id);
}

function run(scenario: ScenarioDefinition, notebookPage: NotebookPageVersion | null) {
  return simulateCase({
    scenario,
    baseDisposition: DEFAULT_BASE_DISPOSITION,
    notebookPage,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

function addEvidenceNote(notebookPage: NotebookPageVersion): NotebookPageVersion {
  return appendPageNote(notebookPage, {
    id: "peng-evidence-note",
    nextVersionId: `${notebookPage.id}-evidence`,
    kind: "evidence",
    sourceCaseId: PENG_HAO.id,
    sourceFactIds: ["peng-conflict-log"],
    sentence: "但设备或出库记录对不上时，先别补，确认是真的少了。",
  });
}

describe("V0.2.2 notebook teaching", () => {
  it("compiles Vera's sentence from only the teaching facts the player used", () => {
    const result = draft();

    expect(result.sourceCaseId).toBe(LIN_MO.id);
    expect(result.sourceFactIds).toEqual(TEACHING_EPISODE.usedFactIds);
    expect(result.sourceFactIds).not.toContain("lin-before-need");
    expect(result.editablePhrase).toBe("箱里少了东西");
    expect(result.scopeOptions.map((option) => option.scope)).toEqual([
      "exact_item",
      "small_part",
      "any_localized_item",
    ]);
  });

  it("saves each circled phrase as a genuinely different fact matcher", () => {
    const exact = page("exact_item");
    const small = page("small_part");
    const any = page("any_localized_item");

    expect(exact.sentence).toContain("这款咖啡机确认少了滤篮");
    expect(small.sentence).toContain("确认少了能单独补发的小配件");
    expect(any.sentence).toContain("客户说箱里少了东西");
    expect(exact.requiredTags).toEqual(["item:filter-basket"]);
    expect(small.requiredTags).toEqual(["scope:small_part"]);
    expect(any.requiredTags).toEqual([]);
  });

  it("refuses a teaching episode that was not rewritten, approved and grounded", () => {
    expect(() => compileMemoryDraft(
      { ...TEACHING_EPISODE, actionSequence: ["ask", "approve"] },
      LIN_MO,
    )).toThrow("rewritten and approved");
    expect(() => compileMemoryDraft(
      { ...TEACHING_EPISODE, usedFactIds: ["lin-urgent"] },
      LIN_MO,
    )).toThrow("did not use a fact that can cue");
  });

  it("keeps a restoration fact as a sourced first note only when the player used it", () => {
    const withTiming = compileMemoryDraft({
      ...TEACHING_EPISODE,
      actionSequence: ["ask", "check", "pin_fact", "rewrite", "approve"],
      usedFactIds: [...TEACHING_EPISODE.usedFactIds, "lin-before-need"],
    }, LIN_MO);

    expect(draft().initialNotes).toEqual([]);
    expect(withTiming.initialNotes).toHaveLength(1);
    expect(withTiming.initialNotes[0]).toMatchObject({
      kind: "restoration",
      sourceCaseId: LIN_MO.id,
      sourceFactIds: ["lin-before-need"],
    });
  });
});

describe("V0.2.2 real scope branches", () => {
  it("creates the authored 2 / 3 / 4 recall ladder across one shared shift", () => {
    const counts = (["exact_item", "small_part", "any_localized_item"] as const).map((scope) => {
      const notebookPage = page(scope);
      return V022_SHIFT_CASES
        .map((scenario) => run(scenario, notebookPage))
        .filter((simulation) => simulation.decisions.some(
          (decision) => decision.trace.recalledPageId === notebookPage.id,
        )).length;
    });

    expect(counts).toEqual([2, 3, 4]);
  });

  it("makes width a tradeoff rather than a copy-only choice", () => {
    const exact = page("exact_item");
    const small = page("small_part");
    const any = page("any_localized_item");

    expect(run(JIANG_TIAN, exact).outcome.action).toBe("dispatch_part");
    expect(run(LUO_QING, exact).outcome.action).toBe("hold_and_verify");
    expect(run(LUO_QING, small).outcome.action).toBe("dispatch_part");
    expect(run(ZHOU_KE, small).outcome.action).toBe("hold_and_verify");
    expect(run(ZHOU_KE, any).outcome.action).toBe("dispatch_part");
    expect(run(PENG_HAO, any).outcome.consequences.hardConstraints.factsResolved).toBe(false);
  });

  it("renders a page turn from trace facts and not from a customer or scenario id", () => {
    const any = page("any_localized_item");
    const original = run(ZHOU_KE, any);
    const renamed: ScenarioDefinition = { ...ZHOU_KE, id: "unrelated-renamed-id" };
    const afterRename = run(renamed, any);

    expect(original.outcome.action).toBe("dispatch_part");
    expect(afterRename.outcome.action).toBe(original.outcome.action);
    expect(afterRename.decisions[0].trace).toMatchObject({
      source: "notebook",
      recalledPageId: any.id,
      recalledScope: "any_localized_item",
    });
    expect(afterRename.decisions[0].trace.matchedFactIds).toContain("zhou-localized");
  });

  it("does not pretend that a nonmatching page was recalled", () => {
    const exact = page("exact_item");
    const result = run(ZHOU_KE, exact);

    expect(result.outcome.action).toBe("hold_and_verify");
    expect(result.decisions[0].trace).toMatchObject({
      source: "base",
      recalledPageId: null,
      recalledScope: null,
      appliedNoteIds: [],
    });
  });
});

describe("V0.2.2 page notes and rollback", () => {
  it("lets a sourced evidence note stop the exact regression without erasing positive transfer", () => {
    const broad = page("any_localized_item", "lin-page-v1");
    const noted = addEvidenceNote(broad);
    const before = run(PENG_HAO, broad);
    const after = run(PENG_HAO, noted);
    const retained = run(JIANG_TIAN, noted);

    expect(before.outcome.action).toBe("dispatch_part");
    expect(before.decisions[0].trace.downweightedFactIds).toContain("peng-conflict-log");
    expect(after.outcome.action).toBe("hold_and_verify");
    expect(after.decisions[0].trace).toMatchObject({
      source: "notebook",
      recalledPageId: noted.id,
      appliedNoteIds: ["peng-evidence-note"],
    });
    expect(noted.notes[0].sourceFactIds).toEqual(["peng-conflict-log"]);
    expect(retained.outcome.action).toBe("dispatch_part");
  });

  it("crosses out only the latest note, preserves the parent and restores the old behavior", () => {
    const original = page("any_localized_item", "lin-page-v1");
    const noted = addEvidenceNote(original);
    const struck = strikeLastNote(noted, "lin-page-v3-struck");

    expect(original.notes).toEqual([]);
    expect(noted.notes).toHaveLength(1);
    expect(struck).toMatchObject({
      id: "lin-page-v3-struck",
      parentPageId: noted.id,
      sentence: original.sentence,
      scope: original.scope,
      notes: [],
    });
    expect(run(PENG_HAO, struck).outcome.action).toBe("dispatch_part");
  });

  it("lets a timing note ask for missing timing and act on the revealed fact", () => {
    const broad = page("any_localized_item", "lin-page-v1");
    const timing = appendPageNote(broad, {
      id: "late-restoration-note",
      kind: "restoration",
      sourceCaseId: LATE_ZHOU_V021.id,
      sourceFactIds: ["zhou-critical", "zhou-after-need"],
      sentence: "但补件得赶上客户真正要用的时候。",
    });
    const result = run(LATE_ZHOU_V021 as ScenarioDefinition, timing);

    expect(result.decisions.map((decision) => decision.dialogueAct.kind)).toEqual(["check", "propose"]);
    expect(result.decisions[0].trace.knownFactIds).not.toContain("zhou-after-need");
    expect(result.decisions[1].trace.appliedNoteIds).toEqual(["late-restoration-note"]);
    expect(result.outcome.action).toBe("replace_unit");
  });

  it("rejects unsourced notes and striking an empty page", () => {
    const original = page("any_localized_item");
    expect(() => appendPageNote(original, {
      id: "unsourced",
      kind: "evidence",
      sourceCaseId: PENG_HAO.id,
      sourceFactIds: [],
      sentence: "先核对。",
    })).toThrow("cite at least one fact");
    expect(() => strikeLastNote(original)).toThrow("empty page");
  });
});

describe("V0.2.2 notebook ledger", () => {
  it("counts page turns once per customer and keeps bad follow-up visible beside cash", () => {
    const broad = page("any_localized_item", "lin-page-ledger");
    const withPage = V022_SHIFT_CASES.map((scenario) => run(scenario, broad));
    const withoutPage = V022_SHIFT_CASES.map((scenario) => run(scenario, null));
    const summary = deriveUsageSummary(broad, withPage, withoutPage);

    expect(summary).toMatchObject({
      pageId: broad.id,
      useCount: 4,
      totalFollowupWork: 3,
      unresolvedCount: 1,
      cashSavedVsNoPage: -38,
    });
    expect(summary.caseIds).toEqual(V022_SHIFT_CASES.map((scenario) => scenario.id));
    expect(summary.uses.find((use) => use.caseId === PENG_HAO.id)).toMatchObject({
      cashSpent: 26,
      followupWork: 2,
      factsResolved: false,
      cashSavedVsNoPage: -26,
    });
  });

  it("does not count a different page id or base behavior as this page's use", () => {
    const exact = page("exact_item", "exact-ledger");
    const any = page("any_localized_item", "any-ledger");
    const simulations = [run(JIANG_TIAN, any), run(LUO_QING, null)];

    expect(deriveUsageSummary(exact, simulations)).toMatchObject({
      useCount: 0,
      totalCashSpent: 0,
      totalFollowupWork: 0,
      cashSavedVsNoPage: null,
    });
  });
});

describe("V0.2.2 authored fact routes", () => {
  it("reveals only the explicit route facts and rejects tampered semantic tags", () => {
    const initial = initialKnownFacts(LIN_MO);
    const advanced = advanceKnownFacts(LIN_MO, initial, "lin-clarify-scope");

    expect(initial.map((fact) => fact.id)).toEqual(["lin-urgent", "lin-vague"]);
    expect(advanced.knownFacts.map((fact) => fact.id)).toContain("lin-localized");
    expect(advanced.transcript.map((line) => line.speaker)).toEqual(["vera", "customer"]);
    expect(() => simulateCase({
      scenario: LIN_MO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      notebookPage: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
      startingKnownFacts: [{ ...LIN_MO.facts[0], generalizationTags: ["forged"] }],
    })).toThrow("does not match the authored fact");
  });
});
