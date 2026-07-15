import { describe, expect, it } from "vitest";
import {
  compileMemoryDraft,
  consultNotebook,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
  skipTeaching,
} from "./engine";
import type {
  BaseDisposition,
  MemoryDraft,
  NotebookBookVersion,
  ScenarioDefinition,
  TeachingEpisode,
} from "./types";

const SOURCE: ScenarioDefinition = {
  id: "source-a",
  role: "teaching_source",
  customer: "林茉",
  title: "确认少了滤篮",
  openingTranscript: [{ speaker: "customer", text: "箱里没有滤篮。" }],
  facts: [
    {
      id: "source-a-localized",
      signal: "issue_localized",
      source: "customer",
      visibleText: "问题只在滤篮。",
      generalizationTags: ["item:filter-basket", "scope:small-part"],
    },
    {
      id: "source-a-evidence",
      signal: "evidence_confirmed",
      source: "order",
      visibleText: "开箱录像确认滤篮缺失。",
    },
  ],
  initialKnownFactIds: ["source-a-localized", "source-a-evidence"],
  proposalText: {
    dispatch_part: "补发滤篮。",
    hold_and_verify: "先停下来核实。",
  },
  outcomes: {
    dispatch_part: {
      action: "dispatch_part",
      customerReply: "可以。",
      summary: "客户恢复使用。",
      consequences: { factsResolved: true, cashSpent: 26, followupWork: 0, customerGoal: "met" },
    },
  },
  teachingSource: {
    familyId: "replace-missing-part",
    before: "以后遇到",
    editablePhrase: "箱里少了东西",
    after: "，就先把少的那件补上。",
    options: [
      {
        scope: "exact",
        phrase: "同款机器确认少了滤篮",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["item:filter-basket"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
      {
        scope: "bounded",
        phrase: "确认少了能单独补发的小件",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["scope:small-part"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
    ],
  },
};

const EPISODE: TeachingEpisode = {
  caseId: SOURCE.id,
  actionSequence: ["ask", "check", "rewrite", "approve"],
  usedFactIds: ["source-a-localized", "source-a-evidence"],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

const DIRECT_DISPOSITION: BaseDisposition = {
  id: "vera-direct",
  label: "先把眼前问题处理掉",
  fallbackAction: "hold_and_verify",
  preferredPersonalityFit: "direct_resolution",
  rationale: "没有熟悉经验时，她会停下来；两段经验都像时，她偏向更快兑现客户诉求。",
};

function bookWithTwoMatchingPages(): NotebookBookVersion {
  const blank = createNotebookBook("book-0");
  const direct = compileMemoryDraft(EPISODE, SOURCE);
  const cautious: MemoryDraft = {
    ...direct,
    familyId: "verify-before-action",
    options: direct.options.map((option) => ({
      ...option,
      phrase: option.scope === "exact" ? "同款机器说少了滤篮" : "确认少了能单独补发的小件",
      preferredAction: "hold_and_verify",
      personalityFit: "cautious_verification",
    })),
  };
  const withA = saveMemoryDraft(blank, direct, "bounded", "page-a", "book-1", "lesson-a");
  return saveMemoryDraft(withA, cautious, "bounded", "page-b", "book-2", "lesson-b");
}

function conflictScenario(id = "conflict-case"): ScenarioDefinition {
  return {
    id,
    role: "page_conflict",
    customer: "程屿",
    title: "确认少了一只可补发的小件",
    openingTranscript: [{ speaker: "customer", text: "机器少了一个小件，录像已经确认。" }],
    facts: SOURCE.facts.map((fact) => ({ ...fact, id: fact.id.replace("source-a", "conflict") })),
    initialKnownFactIds: ["conflict-localized", "conflict-evidence"],
    proposalText: {
      dispatch_part: "我先把少的那件补上。",
      hold_and_verify: "两段经验都像，我先停下来核对。",
    },
    outcomes: {
      dispatch_part: {
        action: "dispatch_part",
        customerReply: "这样就行。",
        summary: "补件恢复了使用。",
        consequences: { factsResolved: true, cashSpent: 18, followupWork: 0, customerGoal: "met" },
      },
      hold_and_verify: {
        action: "hold_and_verify",
        customerReply: "等你确认。",
        summary: "经理复核后补件。",
        consequences: { factsResolved: true, cashSpent: 18, followupWork: 0, customerGoal: "met" },
      },
    },
  };
}

describe("V0.3 immutable notebook book", () => {
  it("saves two sourced pages as new snapshots without mutating their parents", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, "bounded", "page-a", "book-1", "lesson-a");
    const withAB = saveMemoryDraft(withA, draft, "exact", "page-b", "book-2", "lesson-b");

    expect(blank.activePageIds).toEqual([]);
    expect(blank.pagesById).toEqual({});
    expect(withA.activePageIds).toEqual(["page-a"]);
    expect(withAB.activePageIds).toEqual(["page-a", "page-b"]);
    expect(withAB.parentId).toBe(withA.id);
    expect(withAB.pagesById["page-a"]).toBe(withA.pagesById["page-a"]);
    expect(withAB.pagesById["page-b"]).toMatchObject({
      parentPageIds: [],
      sourceCaseIds: [SOURCE.id],
      sourceFactIds: EPISODE.usedFactIds,
    });
  });

  it("keeps the exact book when the player decides not to teach", () => {
    const blank = createNotebookBook("book-0");

    expect(skipTeaching(blank)).toBe(blank);
  });

  it("refuses duplicate page ids and a second teaching action in one window", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, "bounded", "page-a", "book-1", "lesson-a");

    expect(() => saveMemoryDraft(withA, draft, "exact", "page-a", "book-2", "lesson-b"))
      .toThrow("page page-a already exists");
    expect(() => saveMemoryDraft(withA, draft, "exact", "page-b", "book-2", "lesson-a"))
      .toThrow("teaching window lesson-a is already used");
  });

  it("rejects teaching that is not grounded in the source case", () => {
    expect(() => compileMemoryDraft(
      { ...EPISODE, usedFactIds: ["missing-fact"] },
      SOURCE,
    )).toThrow("has no fact missing-fact");
    expect(() => compileMemoryDraft(
      { ...EPISODE, actionSequence: ["ask", "approve"] },
      SOURCE,
    )).toThrow("rewritten and approved");
  });
});

describe("V0.3 multi-page recall", () => {
  it("lets Vera's stable directness decide a genuine same-specificity conflict", () => {
    const book = bookWithTwoMatchingPages();
    const scenario = conflictScenario();
    const trace = consultNotebook(book, scenario, scenario.facts, DIRECT_DISPOSITION);

    expect(trace.candidatePages.map((candidate) => candidate.pageId)).toEqual(["page-a", "page-b"]);
    expect(trace.candidatePages[0].specificity).toBe(trace.candidatePages[1].specificity);
    expect(trace.recalledPageId).toBe("page-a");
    expect(trace.personalityReason).toContain("尽快兑现");
  });

  it("uses a visibly more specific page before personality fills the gap", () => {
    const book = bookWithTwoMatchingPages();
    const pageB = book.pagesById["page-b"];
    const specificB = {
      ...pageB,
      requiredSignals: [...pageB.requiredSignals, "component_minor" as const],
    };
    const specificBook: NotebookBookVersion = {
      ...book,
      pagesById: { ...book.pagesById, "page-b": specificB },
    };
    const scenario = conflictScenario();
    scenario.facts = [
      ...scenario.facts,
      { id: "conflict-minor", signal: "component_minor", source: "order", visibleText: "这是小配件。" },
    ];
    scenario.initialKnownFactIds = [...scenario.initialKnownFactIds, "conflict-minor"];
    const trace = consultNotebook(specificBook, scenario, scenario.facts, DIRECT_DISPOSITION);

    expect(trace.recalledPageId).toBe("page-b");
    expect(trace.personalityReason).toBeNull();
  });

  it("does not use a scenario id as a hidden answer branch", () => {
    const book = bookWithTwoMatchingPages();
    const original = conflictScenario();
    const renamed = conflictScenario("renamed-without-semantic-meaning");

    expect(consultNotebook(book, renamed, renamed.facts, DIRECT_DISPOSITION))
      .toEqual(consultNotebook(book, original, original.facts, DIRECT_DISPOSITION));
  });

  it("simulates the selected page through to a named customer consequence", () => {
    const book = bookWithTwoMatchingPages();
    const scenario = conflictScenario();
    const result = simulateCase({
      scenario,
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });

    expect(result.decision.action).toBe("dispatch_part");
    expect(result.decision.trace.candidatePages).toHaveLength(2);
    expect(result.transcript.at(-1)).toEqual({ speaker: "customer", text: "这样就行。" });
    expect(result.outcome.consequences.factsResolved).toBe(true);
  });

  it("falls back without pretending a page was recalled", () => {
    const book = createNotebookBook("book-0");
    const scenario = conflictScenario();
    const result = simulateCase({
      scenario,
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });

    expect(result.decision.action).toBe("hold_and_verify");
    expect(result.decision.trace).toMatchObject({
      source: "base",
      candidatePages: [],
      recalledPageId: null,
    });
  });
});
